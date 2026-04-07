"""
conftest.py — Fixtures compartilhadas para todos os testes.
Usa SQLite em memória com StaticPool para garantir que todas as
conexões (app + fixtures) compartilhem o mesmo banco.
"""
import os
os.environ["REDIS_URL"] = "memory://"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from passlib.context import CryptContext

from app.database import Base, get_db
from app.main import app
from app.limiter import limiter
from app.models.usuario import Usuario
from app.models.configuracao import Configuracao
from app.models.lead import Lead, HistoricoLead  # noqa: F401 — registra no metadata
from app.models.custo import Custo  # noqa: F401

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def make_engine():
    """Cria engine SQLite em memória com StaticPool (conexão única compartilhada)."""
    return create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


@pytest.fixture()
def db():
    """Banco SQLite em memória — recriado a cada teste via StaticPool."""
    engine = make_engine()
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = Session()

    def override_get_db():
        yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        limiter._storage.reset()
    except Exception:
        pass

    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
        app.dependency_overrides.pop(get_db, None)


@pytest.fixture()
def client(db):
    """TestClient com get_db já configurado pelo fixture db."""
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


@pytest.fixture()
def admin_user(db):
    user = Usuario(
        nome="Admin Teste",
        email="admin@test.com",
        senha_hash=pwd_context.hash("senha123"),
        perfil="admin",
        ativo=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture()
def operacional_user(db):
    user = Usuario(
        nome="Op Teste",
        email="op@test.com",
        senha_hash=pwd_context.hash("senha123"),
        perfil="operacional",
        ativo=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture()
def admin_headers(client, admin_user):
    resp = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "senha123"})
    assert resp.status_code == 200, f"Login falhou: {resp.text}"
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture()
def op_headers(client, operacional_user):
    resp = client.post("/api/auth/login", json={"email": "op@test.com", "senha": "senha123"})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}
