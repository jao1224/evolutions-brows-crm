#!/bin/sh
set -e

echo "Aguardando banco de dados..."
until python -c "
import psycopg2, os, sys
try:
    psycopg2.connect(os.environ['DATABASE_URL'])
    sys.exit(0)
except Exception:
    sys.exit(1)
"; do
  sleep 2
done

echo "Aplicando migrations..."
alembic upgrade head

echo "Executando seed..."
python -c "
from app.database import SessionLocal
from app.seed import seed_configuracao, seed_admin
db = SessionLocal()
try:
    seed_configuracao(db)
    seed_admin(db)
finally:
    db.close()
"

echo "Iniciando API..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
