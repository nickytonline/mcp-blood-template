#!/bin/sh
# Local credentials stay in a private, ignored file. Keycloak state is disposable.
set -eu
cd "$(dirname "$0")/.."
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
    set -- up --build --wait --wait-timeout 180
    ;;
  test)
    export NODE_EXTRA_CA_CERTS="$PWD/.oauth/ca.pem" TEST_OAUTH=1
    exec npm --prefix widgets test
    ;;
  down) set -- down ;;
  *) echo "Usage: sh scripts/oauth-demo.sh up|test|down" >&2; exit 2 ;;
esac
exec docker compose --env-file .env.oauth -f docker-compose.oauth.yml -p mcp-blood-oauth "$@"
