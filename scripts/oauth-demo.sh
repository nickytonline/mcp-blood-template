#!/bin/sh
# Local credentials stay in a private, ignored file. Keycloak state is disposable.
set -eu
cd "$(dirname "$0")/.."
MCP_CIMD=${MCP_CIMD-1}
case "$MCP_CIMD" in
  1|0) ;;
  *) echo "MCP_CIMD must be 1 or 0" >&2; exit 2 ;;
esac
case "${1:-}" in
  up)
    # Never substitute an unrelated resource server's live credentials.
    unset OAUTH_CLIENT_SECRET MCP_DEMO_PASSWORD
    if [ ! -e .env.oauth ]; then
      umask 077
      secret=$(openssl rand -hex 32)
      password=$(openssl rand -hex 16)
      (set -C; printf 'OAUTH_CLIENT_SECRET=%s\nMCP_DEMO_PASSWORD=%s\n' "$secret" "$password" > .env.oauth)
    fi
    if [ ! -f .oauth/localhost.pem ] || ! openssl x509 -in .oauth/localhost.pem -checkend 3600 -noout >/dev/null; then
      umask 077
      mkdir -p .oauth
      openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
        -days 30 -subj '/CN=Blood OAuth local CA' -keyout .oauth/ca.key -out .oauth/ca.pem \
        -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign,cRLSign'
      openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
        -subj '/CN=localhost' -keyout .oauth/localhost.key -out .oauth/localhost.csr
      printf '%s\n' 'subjectAltName=DNS:localhost' 'basicConstraints=critical,CA:FALSE' \
        'extendedKeyUsage=serverAuth' 'keyUsage=critical,digitalSignature' > .oauth/extensions
      openssl x509 -req -in .oauth/localhost.csr -CA .oauth/ca.pem -CAkey .oauth/ca.key \
        -CAcreateserial -days 14 -extfile .oauth/extensions -out .oauth/localhost.pem
      chmod 644 .oauth/ca.pem .oauth/localhost.pem
    fi
    if [ "$MCP_CIMD" = 1 ]; then
      # Merge disjoint realm settings. Keycloak resolves the secret placeholders.
      jq -es '
        if length != 2 or any(.[]; type != "object") then
          error("Expected a realm and a CIMD policy")
        elif (add | length) != (map(length) | add) then
          error("CIMD must not overwrite existing realm settings")
        else add end
      ' oauth/mcp-realm.json oauth/cimd/policy.json > .oauth/cimd-realm.json
      chmod 644 .oauth/cimd-realm.json
    fi
    set -- up --build --wait --wait-timeout 180
    ;;
  test)
    export NODE_EXTRA_CA_CERTS="$PWD/.oauth/ca.pem" TEST_OAUTH=1 TEST_CIMD="$MCP_CIMD"
    exec npm --prefix widgets test
    ;;
  down) set -- down ;;
  *) echo "Usage: sh scripts/oauth-demo.sh up|test|down" >&2; exit 2 ;;
esac
if [ "$MCP_CIMD" = 1 ]; then
  set -- -f oauth/cimd/compose.yml "$@"
fi
exec docker compose --env-file .env.oauth -p mcp-blood-oauth -f docker-compose.oauth.yml "$@"
