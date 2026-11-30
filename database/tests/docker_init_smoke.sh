#!/bin/sh
# Prova la creazione di un database nuovo come la fa docker-compose.yml: le migrazioni devono essere
# eseguite in ordine di VERSIONE, non alfabetico. Usa un container usa e getta, senza toccare arcade-db.
# Uso (dalla radice del repository, in Git Bash o Linux):  sh database/tests/docker_init_smoke.sh
set -eu
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."

NOME=arcade-prova-init
TMP=database/tests/.tmp-init
pulisci() {
  docker rm -f "$NOME" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap pulisci EXIT

fallisci() {
  echo "FAIL: $1"
  exit 1
}

grep -q './database/migrations:/migrations:ro' docker-compose.yml \
  || fallisci "docker-compose.yml non monta le migrazioni in /migrations"
grep -q './database/docker-init:/docker-entrypoint-initdb.d:ro' docker-compose.yml \
  || fallisci "docker-compose.yml non monta database/docker-init"

pulisci
mkdir -p "$TMP/migrations"
cp database/migrations/V*.sql "$TMP/migrations/"
# Una versione a due cifre che dipende dallo schema creato da V1.
printf 'CREATE TABLE core.prova_v99 (id integer);\n' > "$TMP/migrations/V99__prova.sql"

docker create --name "$NOME" -e POSTGRES_PASSWORD=prova-usa-e-getta -e POSTGRES_DB=arcade \
  postgres:16-alpine >/dev/null
docker cp "$TMP/migrations" "$NOME:/migrations"
docker cp database/docker-init/. "$NOME:/docker-entrypoint-initdb.d/"
docker start "$NOME" >/dev/null

attesa=0
until docker logs "$NOME" 2>&1 | grep -q 'init process complete'; do
  if [ -z "$(docker ps -q -f "name=$NOME")" ]; then
    docker logs "$NOME" 2>&1 | grep -E 'ERROR|migrazione:' | tail -5
    fallisci "il database non si e' avviato"
  fi
  attesa=$((attesa + 1))
  [ "$attesa" -lt 300 ] || fallisci "tempo scaduto"
  docker exec "$NOME" true >/dev/null 2>&1 || true
done

pronto=0
until docker exec "$NOME" pg_isready -h 127.0.0.1 -U postgres -d arcade >/dev/null 2>&1; do
  pronto=$((pronto + 1))
  [ "$pronto" -lt 300 ] || fallisci "il database finale non risponde"
done

risultato=$(docker exec "$NOME" psql -h 127.0.0.1 -U postgres -d arcade -At \
  -c "SELECT to_regclass('core.prova_v99') IS NOT NULL")
[ "$risultato" = "t" ] || fallisci "V99 non e' stata eseguita"

ordine=$(docker logs "$NOME" 2>&1 | sed -n 's/^migrazione: .*\/V\([0-9]*\)__.*/\1/p' | tr '\n' ' ')
atteso=$(ls "$TMP/migrations" | sed -n 's/^V\([0-9]*\)__.*/\1/p' | sort -n | tr '\n' ' ')
[ "$ordine" = "$atteso" ] || fallisci "ordine eseguito: $ordine - atteso: $atteso"

echo "PASS: migrazioni eseguite in ordine: $ordine"
