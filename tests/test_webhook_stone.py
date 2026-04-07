"""
test_webhook_stone.py — Testes do webhook Stone (HMAC + idempotência).
"""
import hmac
import hashlib
import json
import pytest
from fastapi.testclient import TestClient
from app.models.lead import Lead, HistoricoLead
from app.models.configuracao import Configuracao

SECRET = "test-secret-stone"
ENDPOINT = "/api/webhook/stone"


def stone_payload(id_transacao="txn_001", email="cliente@test.com", phone="11999990001", amount=15000):
    return {
        "id": id_transacao,
        "amount": amount,
        "customer": {"email": email, "phone": phone},
    }


def make_sig(body: str, secret: str = SECRET) -> str:
    return hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()


@pytest.fixture()
def cs(db):
    """Client Stone: banco com configuração HMAC já inserida."""
    from app.main import app
    from app.database import get_db
    from app.limiter import limiter

    config = Configuracao(stone_hmac_secret=SECRET)
    db.add(config)
    db.commit()

    def override():
        yield db

    app.dependency_overrides[get_db] = override
    try:
        limiter._storage.reset()
    except Exception:
        pass

    with TestClient(app, raise_server_exceptions=False) as c:
        yield c

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Assinatura HMAC
# ---------------------------------------------------------------------------

class TestWebhookAssinatura:

    def test_assinatura_valida_retorna_200(self, cs):
        body = json.dumps(stone_payload())
        resp = cs.post(ENDPOINT, content=body,
                       headers={"Content-Type": "application/json",
                                "X-Stone-Signature": make_sig(body)})
        assert resp.status_code == 200

    def test_assinatura_invalida_retorna_401(self, cs):
        body = json.dumps(stone_payload(id_transacao="txn_002"))
        resp = cs.post(ENDPOINT, content=body,
                       headers={"Content-Type": "application/json",
                                "X-Stone-Signature": "assinatura_errada"})
        assert resp.status_code == 401

    def test_sem_assinatura_retorna_401(self, cs):
        body = json.dumps(stone_payload(id_transacao="txn_003"))
        resp = cs.post(ENDPOINT, content=body,
                       headers={"Content-Type": "application/json"})
        assert resp.status_code == 401

    def test_assinatura_invalida_nao_modifica_banco(self, cs, db):
        body = json.dumps(stone_payload(id_transacao="txn_004"))
        cs.post(ENDPOINT, content=body,
                headers={"Content-Type": "application/json",
                         "X-Stone-Signature": "errada"})
        assert db.query(Lead).count() == 0


# ---------------------------------------------------------------------------
# Processamento de pagamento
# ---------------------------------------------------------------------------

class TestWebhookProcessamento:

    def test_atualiza_lead_existente_por_email(self, cs, db):
        lead = Lead(nome="Cliente", whatsapp="11900010001",
                    email="cliente@test.com", origem="landing_page", status="lead_captado")
        db.add(lead)
        db.commit()

        body = json.dumps(stone_payload(email="cliente@test.com", phone="11900010001"))
        cs.post(ENDPOINT, content=body,
                headers={"Content-Type": "application/json", "X-Stone-Signature": make_sig(body)})

        db.refresh(lead)
        assert lead.status == "pagamento_realizado"

    def test_valor_pago_registrado(self, cs, db):
        lead = Lead(nome="Cliente", whatsapp="11900010002",
                    email="pago@test.com", origem="landing_page", status="lead_captado")
        db.add(lead)
        db.commit()

        body = json.dumps(stone_payload(id_transacao="txn_val", email="pago@test.com",
                                        phone="11900010002", amount=15000))
        cs.post(ENDPOINT, content=body,
                headers={"Content-Type": "application/json", "X-Stone-Signature": make_sig(body)})

        db.refresh(lead)
        assert float(lead.valor_pago) == 150.0

    def test_historico_criado_com_label_stone(self, cs, db):
        lead = Lead(nome="Cliente", whatsapp="11900010003",
                    email="hist@test.com", origem="landing_page", status="lead_captado")
        db.add(lead)
        db.commit()

        body = json.dumps(stone_payload(id_transacao="txn_hist", email="hist@test.com",
                                        phone="11900010003"))
        cs.post(ENDPOINT, content=body,
                headers={"Content-Type": "application/json", "X-Stone-Signature": make_sig(body)})

        historico = db.query(HistoricoLead).filter(HistoricoLead.lead_id == lead.id).first()
        assert historico is not None
        assert historico.alterado_por_label == "stone"
        assert historico.alterado_por is None

    def test_cria_lead_quando_nao_encontrado(self, cs, db):
        body = json.dumps(stone_payload(id_transacao="txn_novo", email="novo@stone.com",
                                        phone="11900010099"))
        cs.post(ENDPOINT, content=body,
                headers={"Content-Type": "application/json", "X-Stone-Signature": make_sig(body)})

        lead = db.query(Lead).filter(Lead.email == "novo@stone.com").first()
        assert lead is not None
        assert lead.origem == "stone"


# ---------------------------------------------------------------------------
# Idempotência
# ---------------------------------------------------------------------------

class TestWebhookIdempotencia:

    def test_reenvio_nao_duplica_registro(self, cs, db):
        body = json.dumps(stone_payload(id_transacao="txn_idem", email="idem@test.com",
                                        phone="11900011001"))
        headers = {"Content-Type": "application/json", "X-Stone-Signature": make_sig(body)}
        cs.post(ENDPOINT, content=body, headers=headers)
        cs.post(ENDPOINT, content=body, headers=headers)
        assert db.query(Lead).filter(Lead.id_transacao_stone == "txn_idem").count() == 1

    def test_reenvio_retorna_already_processed(self, cs, db):
        body = json.dumps(stone_payload(id_transacao="txn_idem2", email="idem2@test.com",
                                        phone="11900011002"))
        headers = {"Content-Type": "application/json", "X-Stone-Signature": make_sig(body)}
        cs.post(ENDPOINT, content=body, headers=headers)
        resp = cs.post(ENDPOINT, content=body, headers=headers)
        assert resp.json()["status"] == "already_processed"
