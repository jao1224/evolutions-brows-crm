import hmac
import hashlib
from datetime import datetime

from sqlalchemy.orm import Session

from app.models.lead import Lead, HistoricoLead, now_brt


def validar_assinatura_stone(payload_bytes: bytes, signature_header: str, secret: str) -> bool:
    if not signature_header:
        return False
    expected = hmac.new(secret.encode(), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)


def processar_pagamento(payload: dict, db: Session) -> dict:
    id_transacao = payload.get("id")
    amount = payload.get("amount", 0)
    customer = payload.get("customer", {})
    email = customer.get("email")
    whatsapp = customer.get("phone")
    valor = amount / 100 if amount else None

    # Idempotência
    if id_transacao and db.query(Lead).filter(Lead.id_transacao_stone == id_transacao).first():
        return {"status": "already_processed"}

    # Busca lead por email ou whatsapp
    lead = None
    if email:
        lead = db.query(Lead).filter(Lead.email == email).first()
    if lead is None and whatsapp:
        lead = db.query(Lead).filter(Lead.whatsapp == whatsapp).first()

    if lead:
        status_anterior = lead.status
        lead.status = "pagamento_realizado"
        lead.valor_pago = valor
        lead.data_pagamento = now_brt()
        lead.id_transacao_stone = id_transacao

        historico = HistoricoLead(
            lead_id=lead.id,
            status_anterior=status_anterior,
            status_novo="pagamento_realizado",
            alterado_por=None,
            alterado_por_label="stone",
            data_alteracao=now_brt(),
        )
        db.add(historico)
    else:
        novo_lead = Lead(
            nome=email or whatsapp or "Desconhecido",
            whatsapp=whatsapp or "",
            email=email,
            origem="stone",
            status="aguardando_pagamento",
            id_transacao_stone=id_transacao,
            valor_pago=valor,
        )
        db.add(novo_lead)

    db.commit()
    return {"status": "processed"}
