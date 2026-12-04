#!/usr/bin/env bash
# Start a real, disposable Frappe + ERPNext site for the Y-app attachment and Calendar tests.
set -euo pipefail
umask 077
dist=$(realpath "${1:?Supply the Office production frontend}")
base=$(mktemp -d)
prefix="office-yapp-${RANDOM}-$$"
db="$prefix-db"
redis="$prefix-redis"
app="$prefix-app"
repo="https://github.com/OpenAEC-Foundation/Y-app-ERPNext.git"
revision=340c8f84b567d517b4d832a8501ce3d17255a6ce
image=frappe/erpnext@sha256:7ecbfbde99a34c4825a0dec88ec5d9cf6137abdeb652e39e47e5311f0f28289c
cleanup() {
  docker rm -fv "$app" "$redis" "$db" >/dev/null 2>&1 || true
  docker network rm "$prefix" >/dev/null 2>&1 || true
  rm -rf -- "$base"
}
trap cleanup EXIT
git init -q "$base/y_next"
git -C "$base/y_next" remote add origin "$repo"
git -C "$base/y_next" sparse-checkout init --no-cone
# Keep the server app and its install hooks. Office supplies the frontend under test.
printf '%s\n' '/*' '!/y_next/public/app/' > "$base/y_next/.git/info/sparse-checkout"
git -C "$base/y_next" fetch -q --filter=blob:none --depth=1 origin "$revision"
git -C "$base/y_next" checkout -q --detach FETCH_HEAD
test "$(git -C "$base/y_next" rev-parse HEAD)" = "$revision"
docker network create "$prefix" >/dev/null
db_password=$(openssl rand -hex 18)
docker run -d --name "$db" --network "$prefix" --network-alias db -e MARIADB_ROOT_PASSWORD="$db_password" mariadb:11.8 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci >/dev/null
docker run -d --name "$redis" --network "$prefix" --network-alias redis redis:7-alpine >/dev/null
docker run -d --name "$app" --network "$prefix" -p 127.0.0.1::8000 --entrypoint sleep "$image" infinity >/dev/null
inside() { docker exec -w /home/frappe/frappe-bench "$app" "$@"; }
tar -C "$base/y_next" --exclude=.git -cf - . | docker exec -i "$app" sh -ec 'cd /home/frappe/frappe-bench && mkdir -p apps/y_next && tar -xf - -C apps/y_next'
inside bash -ec 'if command -v uv >/dev/null; then uv pip install --python env/bin/python --no-deps -e apps/y_next; else env/bin/python -m pip install --no-deps -e apps/y_next; fi'
inside bash -ec 'ls -1 apps >sites/apps.txt; bench set-config -g db_host db; bench set-config -gp db_port 3306; for key in redis_cache redis_queue redis_socketio; do bench set-config -g "$key" redis://redis:6379; done'
for _ in {1..60}; do docker exec "$db" healthcheck.sh --connect --innodb_initialized && break; sleep 2; done
inside bench new-site office.test --mariadb-user-host-login-scope='%' --db-root-password "$db_password" --admin-password "$(openssl rand -hex 18)" --install-app erpnext --install-app y_next
inside bench use office.test
docker cp public/templates/nieuw.docx "$app:/tmp/office-source.docx"
docker cp scripts/yapp-testsite/fixture.py "$app:/tmp/office-fixture.py"
docker exec -w /home/frappe/frappe-bench/sites "$app" ../env/bin/python /tmp/office-fixture.py
docker exec -d -w /home/frappe/frappe-bench "$app" bench serve --port 8000 --noreload
docker exec "$app" cat /tmp/office-client.json > "$base/client.json"
port=$(docker port "$app" 8000/tcp | cut -d: -f2)
url="http://127.0.0.1:$port"
curl -fsS --retry 30 --retry-all-errors --retry-delay 2 -H 'Host: office.test' "$url/api/method/ping" >/dev/null
YAPP_SITE_URL="$url" YAPP_SITE_CLIENT="$base/client.json" node scripts/proef-yapp-editor.mjs "$dist"
