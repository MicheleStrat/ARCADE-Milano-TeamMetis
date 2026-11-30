#!/bin/sh
# Eseguito da PostgreSQL SOLO alla creazione di un volume nuovo (vedi docker-compose.yml).
# Le migrazioni si eseguono in ordine di VERSIONE: l'ordine alfabetico di Docker metterebbe V10..V19 prima di V2.
# I fine riga devono restare LF (vedi .gitattributes).
set -e

for file in $(find /migrations -maxdepth 1 -name 'V*__*.sql' | sort -V); do
  echo "migrazione: $file"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$file"
done
