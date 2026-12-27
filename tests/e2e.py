"""Exercise a compiled ./server over real sockets and pipes with the Python standard library."""

import hashlib
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "server"
SKILL = "skill://example-server/"
UI = "ui://echo"
HTML = ROOT / "widgets/static/echo.html"
MIME = "text/html;profile=mcp-app"
MODERN = "2026-07-28"
VERSIONS = [MODERN, "2025-11-25", "2025-06-18"]
ENV = dict(os.environ, HOST="127.0.0.1", SERVER_NAME="e2e", SERVER_VERSION="1.0",
           SKILLS_DIR=str(ROOT / "skills"), WIDGETS_DIR=str(HTML.parent), LOG_LEVEL="info")


def rpc(method, params, modern=True):
    if modern:
        params = {**params, "_meta": {
            "io.modelcontextprotocol/protocolVersion": MODERN,
            "io.modelcontextprotocol/clientCapabilities": {},
        }}
    return {"jsonrpc": "2.0", "id": "request-1", "method": method, "params": params}


class TransportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        cls.process = subprocess.Popen([SERVER], env=dict(ENV, PORT=str(cls.port)))
        cls.addClassCleanup(cls.stop_server)
        for _ in range(100):
            if cls.process.poll() is not None:
                raise RuntimeError("HTTP server exited during startup")
            try:
                with socket.create_connection(("127.0.0.1", cls.port), timeout=1):
                    return
            except OSError:
                time.sleep(0.05)
        raise TimeoutError("HTTP server never became ready")

    @classmethod
    def stop_server(cls):
        cls.process.terminate()
        try:
            status = cls.process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            cls.process.kill()
            cls.process.wait()
            raise
        if status != 0:
            raise RuntimeError(f"Server exited with {status} after SIGTERM")

    def request(self, method="POST", path="/mcp", body=None, headers=None, status=200):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            if isinstance(body, dict):
                body = json.dumps(body)
            conn.request(method, path, body, {
                "Content-Type": "application/json; charset=utf-8",
                "Accept": "application/json, text/event-stream",
                **(headers or {}),
            })
            response = conn.getresponse()
            raw = response.read()
            self.assertEqual(response.status, status, raw)
            if raw and response.getheader("Content-Type", "").startswith("application/json"):
                return response.headers, json.loads(raw)
            return response.headers, raw
        finally:
            conn.close()

    def modern(self, method, **params):
        headers, reply = self.request(body=rpc(method, params),
                                      headers={"MCP-Protocol-Version": MODERN})
        self.assertNotIn("Mcp-Session-Id", headers)
        self.assertEqual(reply["id"], "request-1")
        result = reply["result"]
        self.assertEqual(result["resultType"], "complete")
        self.assertEqual(result["_meta"]["io.modelcontextprotocol/serverInfo"]["name"], "e2e")
        if method != "tools/call":
            self.assertEqual((result["ttlMs"], result["cacheScope"]), (300000, "public"))
        return result

    def test_http_boundary(self):
        self.assertEqual(self.request("GET", "/health")[1], {"status": "ok"})
        self.request("GET", status=405)
        self.request("GET", "/missing", status=404)
        self.request(headers={"Content-Type": "text/plain"}, body="{}", status=415)
        self.request(headers={"Origin": "https://untrusted.invalid"}, body="{}", status=403)
        self.assertEqual(self.request(body="{", status=400)[1]["error"]["code"], -32700)

    def test_discovery_and_tools(self):
        discovery = self.modern("server/discover")
        self.assertEqual(discovery["supportedVersions"], VERSIONS)
        self.assertNotIn("extensions", discovery["capabilities"])
        self.assertIn(SKILL + "SKILL.md", discovery["instructions"])
        tools = {tool["name"]: tool for tool in self.modern("tools/list")["tools"]}
        self.assertEqual(set(tools), {"echo", "skill_manifest"})
        self.assertEqual(tools["echo"]["inputSchema"]["required"], ["message"])
        self.assertEqual(tools["echo"]["outputSchema"]["required"], ["echo"])
        self.assertEqual(tools["echo"]["annotations"], {
            "readOnlyHint": True, "idempotentHint": True, "openWorldHint": False,
        })
        for args in [{}, {"message": 12}, {"message": "x", "extra": "y"}]:
            self.assertTrue(self.modern("tools/call", name="echo", arguments=args)["isError"])
        result = self.modern("tools/call", name="skill_manifest", arguments={"name": "absent"})
        self.assertTrue(result["isError"])
        message = 'Two lines\n"quoted" 🩸'
        echo = self.modern("tools/call", name="echo", arguments={"message": message})
        self.assertEqual(echo["structuredContent"], {"echo": message})
        self.assertEqual(json.loads(echo["content"][0]["text"]), echo["structuredContent"])

    def test_public_widget_and_mcp_resource(self):
        tools = {t["name"]: t for t in self.modern("tools/list")["tools"]}
        self.assertEqual(tools["echo"]["_meta"]["ui"]["resourceUri"], UI)
        self.assertNotIn("_meta", tools["skill_manifest"])
        resources = {r["uri"]: r for r in self.modern("resources/list")["resources"]}
        self.assertEqual(resources[UI]["mimeType"], MIME)
        html = HTML.read_bytes()
        self.assertEqual(resources[UI]["size"], len(html))
        resource = self.modern("resources/read", uri=UI)["contents"][0]
        self.assertEqual(resource["mimeType"], MIME)
        self.assertEqual(resource["text"].encode(), html)
        headers, body = self.request("GET", "/widgets/echo.html", headers={"Origin": "null"})
        self.assertEqual(body, html)
        self.assertEqual(headers["Content-Type"], "text/html; charset=utf-8")
        self.assertEqual(headers["Access-Control-Allow-Origin"], "*")
        self.assertNotIn("Set-Cookie", headers)
        self.assertNotIn("Access-Control-Allow-Credentials", headers)
        for path in ["SKILL.md", "src/echo.ts", "echo.js", "package.json", "missing.html",
                     "../skills/example-server/SKILL.md", "skill_manifest.html"]:
            self.request("GET", "/widgets/" + path, status=404)
        self.request("POST", "/widgets/echo.html", status=405)

    def test_stdio_widgets(self):
        requests = [rpc("tools/list", {}), rpc("resources/read", {"uri": UI})]
        run = subprocess.run([SERVER, "--stdio"], env=ENV, timeout=5, check=True,
                             input="".join(json.dumps(r) + "\n" for r in requests),
                             capture_output=True, text=True)
        listing, resource = [json.loads(line)["result"] for line in run.stdout.splitlines()]
        echo = next(tool for tool in listing["tools"] if tool["name"] == "echo")
        self.assertEqual(echo["_meta"]["ui"]["resourceUri"], UI)
        self.assertEqual(resource["contents"][0]["text"].encode(), HTML.read_bytes())

    def test_skill_integrity(self):
        resources = {r["uri"]: r for r in self.modern("resources/list")["resources"]}
        uri = SKILL + "SKILL.md"
        raw = (ROOT / "skills/example-server/SKILL.md").read_bytes()
        self.assertEqual(resources[uri]["size"], len(raw))
        self.assertEqual(resources[uri]["mimeType"], "text/markdown")
        file = self.modern("resources/read", uri=uri)["contents"][0]
        self.assertEqual(file["text"].encode(), raw)
        data = self.modern("resources/read", uri=SKILL + "manifest.json")["contents"][0]
        manifest = json.loads(data["text"])
        self.assertEqual(manifest["resources"], [{
            "uri": uri, "digest": "sha256:" + hashlib.sha256(raw).hexdigest(), "size": len(raw),
        }])
        tool = self.modern("tools/call", name="skill_manifest", arguments={"name": "example-server"})
        self.assertEqual(manifest, tool["structuredContent"])
        missing = rpc("resources/read", {"uri": SKILL + "../.env"})
        self.assertEqual(self.request(body=missing)[1]["error"]["code"], -32602)
        self.assertEqual(self.request(body=rpc("skills/list", {}))[1]["error"]["code"], -32601)

    def test_legacy_sessions(self):
        for version in VERSIONS[1:]:
            with self.subTest(version=version):
                init = rpc("initialize", {"protocolVersion": version, "capabilities": {},
                           "clientInfo": {"name": "test", "version": "1"}}, modern=False)
                headers, reply = self.request(body=init)
                self.assertEqual(reply["result"]["protocolVersion"], version)
                ctx = {"Mcp-Session-Id": headers["Mcp-Session-Id"], "MCP-Protocol-Version": version}
                self.request(body={"jsonrpc": "2.0", "method": "notifications/initialized"},
                             headers=ctx, status=202)
                listing = self.request(body=rpc("tools/list", {}, False), headers=ctx)[1]["result"]
                echo = next(tool for tool in listing["tools"] if tool["name"] == "echo")
                self.assertEqual(echo["_meta"]["ui"]["resourceUri"], UI)
                read = rpc("resources/read", {"uri": UI}, False)
                widget = self.request(body=read, headers=ctx)[1]["result"]["contents"][0]
                self.assertEqual(widget["text"].encode(), HTML.read_bytes())
                call = rpc("tools/call", {"name": "echo", "arguments": {"message": version}}, False)
                result = self.request(body=call, headers=ctx)[1]["result"]
                self.assertNotIn("resultType", result)
                self.assertEqual(result["structuredContent"], {"echo": version})
                missing = rpc("resources/read", {"uri": SKILL + "nope"}, False)
                self.assertEqual(self.request(body=missing, headers=ctx)[1]["error"]["code"], -32002)
                self.request("DELETE", headers=ctx, status=204)
                self.request(body=call, headers=ctx, status=404)

    def test_invalid_config_explains_the_problem_on_stderr(self):
        run = subprocess.run([SERVER], env=dict(ENV, PORT="65536"), timeout=5,
                             capture_output=True, text=True)
        self.assertNotEqual(run.returncode, 0)
        self.assertEqual(run.stdout, "")
        self.assertIn("PORT", json.loads(run.stderr)["message"])

    def test_piped_stdio(self):
        req = rpc("tools/call", {"name": "echo", "arguments": {"message": "secret sample"}})
        run = subprocess.run([SERVER, "--stdio"], env=dict(ENV, PORT="3000"), timeout=5,
                             input=json.dumps(req), capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(run.stdout)["result"]["structuredContent"], {"echo": "secret sample"})
        self.assertEqual(json.loads(run.stderr)["toolName"], "echo")
        self.assertNotIn("secret sample", run.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
