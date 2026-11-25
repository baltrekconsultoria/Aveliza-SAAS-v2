#!/usr/bin/env bash
set -euo pipefail
test "$PGHOST" = 127.0.0.1
test "$PGDATABASE" = aveliza_persist06_disposable
test -z "${SUPABASE_DB_URL:-}${DATABASE_URL:-}"
test -n "${P06_CI_PG_CONTAINER:-}"
test -n "${P06_CI_TLS_DIR:-}"
# Only operate on the job's disposable postgres service, not any external server.
test "$(docker inspect --format '{{.Config.Image}}' "$P06_CI_PG_CONTAINER")" = postgres:17
mkdir -p "$P06_CI_TLS_DIR"
chmod 700 "$P06_CI_TLS_DIR"
umask 077
cd "$P06_CI_TLS_DIR"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=P06 disposable test CA' -keyout ca.key -out ca.pem >/dev/null 2>&1
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=P06 unrelated test CA' -keyout wrong.key -out wrong.pem >/dev/null 2>&1
openssl req -newkey rsa:2048 -nodes -subj '/CN=localhost' -keyout server.key -out server.csr >/dev/null 2>&1
printf 'subjectAltName=DNS:localhost,IP:127.0.0.1\nextendedKeyUsage=serverAuth\n' > server.ext
openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 -extfile server.ext -out server.pem >/dev/null 2>&1
docker exec "$P06_CI_PG_CONTAINER" mkdir -p /tmp/p06-ci-tls
docker cp server.pem "$P06_CI_PG_CONTAINER":/tmp/p06-ci-tls/server.pem
docker cp server.key "$P06_CI_PG_CONTAINER":/tmp/p06-ci-tls/server.key
docker exec -u root "$P06_CI_PG_CONTAINER" sh -c 'chown -R postgres:postgres /tmp/p06-ci-tls && chmod 700 /tmp/p06-ci-tls && chmod 600 /tmp/p06-ci-tls/server.key && chmod 644 /tmp/p06-ci-tls/server.pem'
psql -X -v ON_ERROR_STOP=1 -c "alter system set ssl_cert_file='/tmp/p06-ci-tls/server.pem'"
psql -X -v ON_ERROR_STOP=1 -c "alter system set ssl_key_file='/tmp/p06-ci-tls/server.key'"
psql -X -v ON_ERROR_STOP=1 -c "alter system set ssl=on"
psql -X -v ON_ERROR_STOP=1 -c "select pg_reload_conf()"
for i in $(seq 1 15); do
 if PGSSLMODE=require psql -X -Atq -c "select ssl from pg_stat_ssl where pid=pg_backend_pid()" | grep -qx t; then
  echo "P06 local PostgreSQL TLS active"
  exit 0
 fi
 sleep 1
done
echo "P06 local TLS startup failed" >&2
exit 1
