#!/usr/bin/env bash
# Sobe o ambiente desta cópia do repositório (clone ou worktree).
# Cada cópia tem portas, banco (projeto compose) e pasta de anexos próprios,
# guardados em .balcao/ (ignorado pelo git). Rodar de novo reaproveita tudo.
# Requisitos: bash 3.2+, Node, Docker (compose v2) e Git. Nada além disso.
set -eu

die() { echo "up.sh: $*" >&2; exit 1; }

for cmd in git node npm npx docker cksum; do
  command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' não encontrado no PATH"
done

# --- identidade da cópia -----------------------------------------------------
ROOT=$(git rev-parse --show-toplevel) || die "rode dentro de um repositório git"
cd "$ROOT"
# caminho no formato do sistema (D:/... no Windows), exigido pelo Node para caminhos absolutos
# (sem barras no texto do -e: o Git Bash do Windows as converteria como se fossem caminhos)
ROOT_NATIVE=$(node -e 'console.log(process.cwd().split(String.fromCharCode(92)).join(String.fromCharCode(47)))')

STATE="$ROOT/.balcao"
mkdir -p "$STATE/pids" "$STATE/logs" "$STATE/uploads"

# nome legível + soma do caminho real: duas cópias com o mesmo nome em pastas diferentes não colidem
base=$(basename "$ROOT" | tr 'A-Z' 'a-z' | sed 's/[^a-z0-9]/-/g')
sum=$(printf '%s' "$(pwd -P)" | cksum | cut -d' ' -f1)
ID=$(printf '%s-%06d' "$base" $((sum % 1000000)))

# --- portas (escolhidas uma vez, reaproveitadas depois) ----------------------
if [ ! -f "$STATE/copia.env" ]; then
  # três servidores abertos ao mesmo tempo garantem três portas distintas e livres agora
  set -- $(node -e '
    var net = require("net"), srv = [], ports = [];
    function next() {
      if (ports.length === 3) { srv.forEach(function (s) { s.close(); }); console.log(ports.join(" ")); return; }
      var s = net.createServer();
      s.listen(0, function () { ports.push(s.address().port); srv.push(s); next(); });
    }
    next();
  ')
  [ $# -eq 3 ] || die "não foi possível escolher portas livres"
  printf 'API_PORT=%s\nWEB_PORT=%s\nDB_PORT=%s\nPROJ=balcao-%s\n' "$1" "$2" "$3" "$ID" > "$STATE/copia.env"
fi
. "$STATE/copia.env"
: "${API_PORT:?copia.env sem API_PORT}" "${WEB_PORT:?copia.env sem WEB_PORT}" \
  "${DB_PORT:?copia.env sem DB_PORT}" "${PROJ:?copia.env sem PROJ}"
echo "Cópia $PROJ: API $API_PORT, front $WEB_PORT, banco $DB_PORT"

# --- api/.env desta cópia (os scripts npm exigem --env-file=.env) ------------
cat > "$STATE/api.env.new" <<EOF
DATABASE_URL=postgresql://balcao:balcao@localhost:$DB_PORT/balcao
PORT=$API_PORT
UPLOAD_DIR=$ROOT_NATIVE/.balcao/uploads
CORS_ORIGIN=http://localhost:$WEB_PORT
AI_MODE=fake
JWT_SECRET=dev-secret
TRIAGE_INTERVAL_MS=2000
EOF
# só troca se mudou: reescrever o mesmo conteúdo não deve acordar processos já no ar
if cmp -s "$STATE/api.env.new" api/.env 2>/dev/null; then
  rm "$STATE/api.env.new"
else
  mv "$STATE/api.env.new" api/.env
fi

# --- processos ---------------------------------------------------------------
# set -m: cada serviço em segundo plano vira líder do próprio grupo de processos,
# então o PID gravado é também o PGID (o down.sh derruba o grupo inteiro).
set -m

alive() { # serviço: o grupo de processos gravado ainda tem algum processo vivo?
  [ -f "$STATE/pids/$1" ] && kill -0 -- "-$(cat "$STATE/pids/$1")" 2>/dev/null
}

# --- dependências: npm ci só se faltar node_modules ou o lockfile mudou -----
INSTALLED_API=0
ensure_install() { # nome pasta
  [ -f "$2/package.json" ] || return 0
  [ -f "$2/package-lock.json" ] || die "$2/package.json sem package-lock.json (o npm ci exige o lockfile)"
  lock=$(cksum < "$2/package-lock.json" | cut -d' ' -f1)
  if [ -d "$2/node_modules" ] && [ "$(cat "$STATE/install-$1" 2>/dev/null)" = "$lock" ]; then
    return 0
  fi
  # o npm ci apaga node_modules: com a API, o worker ou o front no ar isso os derrubaria no meio
  for svc in api worker web; do
    ! alive "$svc" || die "dependências de '$1' precisam ser instaladas, mas '$svc' está no ar; rode scripts/down.sh e suba de novo"
  done
  echo "Instalando dependências: $1"
  (cd "$2" && npm ci --no-audit --no-fund)
  echo "$lock" > "$STATE/install-$1"
  [ "$1" != api ] || INSTALLED_API=1
}
ensure_install root .
ensure_install api api
ensure_install web web

# o cliente do Prisma precisa ser gerado após instalar ou quando o schema muda
schema=$(cksum < api/prisma/schema.prisma | cut -d' ' -f1)
if [ "$INSTALLED_API" = 1 ] || [ "$(cat "$STATE/prisma-schema" 2>/dev/null)" != "$schema" ]; then
  echo "Gerando o cliente do Prisma"
  (cd api && npx prisma generate)
  echo "$schema" > "$STATE/prisma-schema"
fi

# --- hook de pre-commit ------------------------------------------------------
# caminho relativo: vale em qualquer worktree, pois a config é compartilhada e cada uma resolve na própria raiz
git config core.hooksPath .githooks

# --- banco ------------------------------------------------------------------
echo "Subindo o banco ($PROJ)"
BALCAO_DB_PORT=$DB_PORT docker compose -p "$PROJ" up -d
# -h 127.0.0.1 força TCP: durante a inicialização o Postgres só aceita socket local
i=0
until docker compose -p "$PROJ" exec -T db pg_isready -U balcao -d balcao -h 127.0.0.1 >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -lt 60 ] || die "banco não ficou pronto em 60 s (docker compose -p $PROJ logs db)"
  sleep 1
done

echo "Aplicando migrations e seed"
(cd api && npx prisma migrate deploy)
(cd api && npm run seed)

# --- API, worker e front -----------------------------------------------------
start() { # serviço pasta comando...
  name=$1; dir=$2; shift 2
  if alive "$name"; then
    echo "$name já está no ar (grupo $(cat "$STATE/pids/$name"))"
    return 0
  fi
  echo "Iniciando $name"
  (cd "$dir" && exec nohup "$@" </dev/null >"$STATE/logs/$name.log" 2>&1) &
  echo $! > "$STATE/pids/$name"
}
start api api npm run dev
start worker api npm run worker
start web web env "VITE_API_URL=http://localhost:$API_PORT" npx vite --port "$WEB_PORT" --strictPort

wait_http() { # serviço url
  i=0
  until node -e 'fetch(process.argv[1], { signal: AbortSignal.timeout(3000) }).then(function (r) { process.exit(r.status === 200 ? 0 : 1); }, function () { process.exit(1); })' "$2"; do
    reason=
    alive "$1" || reason="encerrou"
    i=$((i + 1))
    [ "$i" -lt 60 ] || reason="não respondeu em 60 s"
    if [ -n "$reason" ]; then
      echo "up.sh: $1 $reason ($2). Fim de .balcao/logs/$1.log:" >&2
      tail -n 20 "$STATE/logs/$1.log" >&2
      exit 1
    fi
    sleep 1
  done
}
wait_http api "http://localhost:$API_PORT/api/health"
wait_http web "http://localhost:$WEB_PORT/"
# o worker não tem porta: confirma só que não caiu na partida
sleep 1
alive worker || { echo "up.sh: worker encerrou. Fim de .balcao/logs/worker.log:" >&2; tail -n 20 "$STATE/logs/worker.log" >&2; exit 1; }

echo "API: http://localhost:$API_PORT"
echo "Front: http://localhost:$WEB_PORT"
echo "Banco: postgresql://balcao:***@localhost:$DB_PORT/balcao (container $PROJ-db-1)"
echo "Anexos: $ROOT/.balcao/uploads"
