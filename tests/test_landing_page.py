"""
test_landing_page.py — Testes do POST /api/leads (landing page pública).

Simula exatamente o que a landing page faz: envia nome + whatsapp
(e opcionalmente email, cidade, UTMs) sem autenticação.
"""
import pytest
from app.models.lead import Lead


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

ENDPOINT = "/api/leads"

def payload(**kwargs):
    """Payload mínimo válido da landing page com overrides opcionais."""
    base = {"nome": "Maria Silva", "whatsapp": "11999990001", "email": "maria@test.com"}
    base.update(kwargs)
    return base


# ---------------------------------------------------------------------------
# Criação básica
# ---------------------------------------------------------------------------

class TestLandingPageCriacaoBasica:

    def test_cria_lead_retorna_201(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert resp.status_code == 201

    def test_resposta_contem_id(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert "id" in resp.json()
        assert isinstance(resp.json()["id"], int)

    def test_origem_e_sempre_landing_page(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert resp.json()["origem"] == "landing_page"

    def test_status_inicial_e_lead_captado(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert resp.json()["status"] == "lead_captado"

    def test_nome_e_whatsapp_preservados(self, client):
        resp = client.post(ENDPOINT, json=payload(nome="João Costa", whatsapp="21988880002"))
        data = resp.json()
        assert data["nome"] == "João Costa"
        assert data["whatsapp"] == "21988880002"

    def test_data_entrada_preenchida_automaticamente(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert resp.json()["data_entrada"] is not None

    def test_criado_por_e_nulo_para_landing_page(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert resp.json()["criado_por"] is None


# ---------------------------------------------------------------------------
# Campos opcionais
# ---------------------------------------------------------------------------

class TestLandingPageCamposOpcionais:

    def test_email_opcional_salvo(self, client):
        resp = client.post(ENDPOINT, json=payload(email="maria@email.com"))
        assert resp.json()["email"] == "maria@email.com"

    def test_cidade_opcional_salva(self, client):
        resp = client.post(ENDPOINT, json=payload(cidade="São Paulo"))
        assert resp.json()["cidade"] == "São Paulo"

    def test_estado_opcional_salvo(self, client):
        resp = client.post(ENDPOINT, json=payload(estado="SP"))
        assert resp.json()["estado"] == "SP"

    def test_utms_salvos(self, client):
        resp = client.post(ENDPOINT, json=payload(
            utm_source="instagram",
            utm_medium="stories",
            utm_campaign="lancamento2025",
        ))
        data = resp.json()
        assert data["utm_source"] == "instagram"
        assert data["utm_medium"] == "stories"
        assert data["utm_campaign"] == "lancamento2025"

    def test_sem_campos_opcionais_retorna_nulos(self, client):
        resp = client.post(ENDPOINT, json=payload())
        data = resp.json()
        assert data["cidade"] is None
        assert data["estado"] is None
        assert data["utm_source"] is None

    def test_lead_completo_todos_campos(self, client):
        resp = client.post(ENDPOINT, json=payload(
            nome="Ana Souza",
            whatsapp="31977770003",
            email="ana@email.com",
            cidade="Belo Horizonte",
            estado="MG",
            utm_source="google",
            utm_medium="cpc",
            utm_campaign="evento-bh",
        ))
        assert resp.status_code == 201
        data = resp.json()
        assert data["nome"] == "Ana Souza"
        assert data["cidade"] == "Belo Horizonte"
        assert data["utm_campaign"] == "evento-bh"


# ---------------------------------------------------------------------------
# Persistência no banco
# ---------------------------------------------------------------------------

class TestLandingPagePersistencia:

    def test_lead_salvo_no_banco(self, client, db):
        client.post(ENDPOINT, json=payload(whatsapp="11900000010"))
        lead = db.query(Lead).filter(Lead.whatsapp == "11900000010").first()
        assert lead is not None
        assert lead.nome == "Maria Silva"

    def test_origem_no_banco_e_landing_page(self, client, db):
        client.post(ENDPOINT, json=payload(whatsapp="11900000011"))
        lead = db.query(Lead).filter(Lead.whatsapp == "11900000011").first()
        assert lead.origem == "landing_page"

    def test_status_no_banco_e_lead_captado(self, client, db):
        client.post(ENDPOINT, json=payload(whatsapp="11900000012"))
        lead = db.query(Lead).filter(Lead.whatsapp == "11900000012").first()
        assert lead.status == "lead_captado"

    def test_multiplos_leads_salvos(self, client, db):
        client.post(ENDPOINT, json=payload(whatsapp="11900000020"))
        client.post(ENDPOINT, json=payload(whatsapp="11900000021"))
        client.post(ENDPOINT, json=payload(whatsapp="11900000022"))
        total = db.query(Lead).count()
        assert total == 3


# ---------------------------------------------------------------------------
# Validação de campos obrigatórios
# ---------------------------------------------------------------------------

class TestLandingPageValidacao:

    def test_sem_nome_retorna_422(self, client):
        resp = client.post(ENDPOINT, json={"whatsapp": "11999990001", "email": "x@test.com"})
        assert resp.status_code == 422

    def test_sem_whatsapp_retorna_422(self, client):
        resp = client.post(ENDPOINT, json={"nome": "Maria", "email": "x@test.com"})
        assert resp.status_code == 422

    def test_sem_email_retorna_422(self, client):
        resp = client.post(ENDPOINT, json={"nome": "Maria", "whatsapp": "11999990001"})
        assert resp.status_code == 422

    def test_payload_vazio_retorna_422(self, client):
        resp = client.post(ENDPOINT, json={})
        assert resp.status_code == 422

    def test_nome_vazio_retorna_422(self, client):
        resp = client.post(ENDPOINT, json={"whatsapp": "11999990001", "email": "x@test.com"})
        assert resp.status_code == 422

    def test_payload_invalido_nao_cria_registro(self, client, db):
        client.post(ENDPOINT, json={"whatsapp": "11999990001"})  # sem nome e email
        assert db.query(Lead).count() == 0


# ---------------------------------------------------------------------------
# Duplicidade de WhatsApp
# ---------------------------------------------------------------------------

class TestLandingPageDuplicidade:

    def test_whatsapp_duplicado_retorna_409(self, client):
        client.post(ENDPOINT, json=payload(whatsapp="11999990099"))
        resp = client.post(ENDPOINT, json=payload(whatsapp="11999990099"))
        assert resp.status_code == 409

    def test_409_contem_mensagem_de_erro(self, client):
        client.post(ENDPOINT, json=payload(whatsapp="11999990098"))
        resp = client.post(ENDPOINT, json=payload(whatsapp="11999990098"))
        assert "detail" in resp.json()

    def test_duplicado_nao_cria_segundo_registro(self, client, db):
        client.post(ENDPOINT, json=payload(whatsapp="11999990097"))
        client.post(ENDPOINT, json=payload(whatsapp="11999990097"))
        assert db.query(Lead).filter(Lead.whatsapp == "11999990097").count() == 1

    def test_whatsapp_diferente_permite_novo_cadastro(self, client):
        r1 = client.post(ENDPOINT, json=payload(whatsapp="11999990050"))
        r2 = client.post(ENDPOINT, json=payload(whatsapp="11999990051"))
        assert r1.status_code == 201
        assert r2.status_code == 201

    def test_mesmo_nome_whatsapp_diferente_permitido(self, client):
        r1 = client.post(ENDPOINT, json=payload(nome="Clone", whatsapp="11999990060"))
        r2 = client.post(ENDPOINT, json=payload(nome="Clone", whatsapp="11999990061"))
        assert r1.status_code == 201
        assert r2.status_code == 201


# ---------------------------------------------------------------------------
# Endpoint não requer autenticação
# ---------------------------------------------------------------------------

class TestLandingPageSemAutenticacao:

    def test_sem_token_retorna_201(self, client):
        """Landing page é pública — não deve exigir JWT."""
        resp = client.post(ENDPOINT, json=payload(whatsapp="11999990070"))
        assert resp.status_code == 201

    def test_token_invalido_ainda_cria_lead(self, client):
        """Token inválido não deve bloquear endpoint público."""
        resp = client.post(
            ENDPOINT,
            json=payload(whatsapp="11999990071"),
            headers={"Authorization": "Bearer token_invalido"},
        )
        assert resp.status_code == 201

    def test_nao_expoe_senha_hash_na_resposta(self, client):
        resp = client.post(ENDPOINT, json=payload())
        assert "senha_hash" not in resp.json()
        assert "senha" not in resp.json()
