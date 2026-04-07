"""
test_auth.py — Testes de autenticação JWT e gestão de usuários.
"""
import pytest


class TestLogin:

    def test_login_valido_retorna_200(self, client, admin_user):
        resp = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "senha123"})
        assert resp.status_code == 200

    def test_login_retorna_access_token(self, client, admin_user):
        resp = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "senha123"})
        assert "access_token" in resp.json()
        assert resp.json()["access_token"] != ""

    def test_login_retorna_refresh_token(self, client, admin_user):
        resp = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "senha123"})
        assert "refresh_token" in resp.json()

    def test_senha_errada_retorna_401(self, client, admin_user):
        resp = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "errada"})
        assert resp.status_code == 401

    def test_email_inexistente_retorna_401(self, client):
        resp = client.post("/api/auth/login", json={"email": "nao@existe.com", "senha": "qualquer"})
        assert resp.status_code == 401

    def test_usuario_inativo_retorna_401(self, client, db):
        from app.models.usuario import Usuario
        from passlib.context import CryptContext
        pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
        user = Usuario(nome="Inativo", email="inativo@test.com",
                       senha_hash=pwd.hash("senha123"), perfil="operacional", ativo=False)
        db.add(user)
        db.commit()
        resp = client.post("/api/auth/login", json={"email": "inativo@test.com", "senha": "senha123"})
        assert resp.status_code == 401

    def test_resposta_nao_expoe_senha_hash(self, client, admin_user):
        resp = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "senha123"})
        assert "senha_hash" not in resp.json()
        assert "senha" not in resp.json()


class TestMe:

    def test_me_retorna_dados_do_usuario(self, client, admin_headers, admin_user):
        resp = client.get("/api/auth/me", headers=admin_headers)
        assert resp.status_code == 200
        assert resp.json()["email"] == "admin@test.com"

    def test_me_sem_token_retorna_401(self, client):
        resp = client.get("/api/auth/me")
        assert resp.status_code == 401

    def test_me_token_invalido_retorna_401(self, client):
        resp = client.get("/api/auth/me", headers={"Authorization": "Bearer invalido"})
        assert resp.status_code == 401

    def test_me_nao_expoe_senha_hash(self, client, admin_headers):
        resp = client.get("/api/auth/me", headers=admin_headers)
        assert "senha_hash" not in resp.json()


class TestUsuarios:

    def test_admin_cria_usuario(self, client, admin_headers):
        resp = client.post("/api/usuarios", json={
            "nome": "Novo", "email": "novo@test.com",
            "senha": "senha123", "perfil": "operacional",
        }, headers=admin_headers)
        assert resp.status_code == 201

    def test_operacional_nao_pode_criar_usuario(self, client, op_headers):
        resp = client.post("/api/usuarios", json={
            "nome": "Novo", "email": "novo2@test.com",
            "senha": "senha123", "perfil": "operacional",
        }, headers=op_headers)
        assert resp.status_code == 403

    def test_soft_delete_desativa_usuario(self, client, db, admin_headers, operacional_user):
        resp = client.delete(f"/api/usuarios/{operacional_user.id}", headers=admin_headers)
        assert resp.status_code == 204
        db.refresh(operacional_user)
        assert operacional_user.ativo is False

    def test_usuario_deletado_nao_consegue_logar(self, client, db, admin_headers, operacional_user):
        client.delete(f"/api/usuarios/{operacional_user.id}", headers=admin_headers)
        resp = client.post("/api/auth/login", json={"email": "op@test.com", "senha": "senha123"})
        assert resp.status_code == 401
