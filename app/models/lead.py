from datetime import datetime, timezone, timedelta
from sqlalchemy import Column, DateTime, ForeignKey, Integer, Numeric, String
from app.database import Base

BRT = timezone(timedelta(hours=-3))

def now_brt() -> datetime:
    return datetime.now(tz=BRT).replace(tzinfo=None)


class Lead(Base):
    __tablename__ = "lead"

    id = Column(Integer, primary_key=True, index=True)
    nome = Column(String, nullable=False)
    whatsapp = Column(String, unique=True, nullable=False)
    email = Column(String, nullable=True)
    cidade = Column(String, nullable=True)
    estado = Column(String, nullable=True)
    origem = Column(String, nullable=False)
    status = Column(String, nullable=False)
    valor_pago = Column(Numeric(10, 2), nullable=True)
    data_entrada = Column(DateTime, default=now_brt, nullable=False)
    data_pagamento = Column(DateTime, nullable=True)
    id_transacao_stone = Column(String, unique=True, nullable=True)
    utm_source = Column(String, nullable=True)
    utm_medium = Column(String, nullable=True)
    utm_campaign = Column(String, nullable=True)
    criado_por = Column(Integer, ForeignKey("usuario.id"), nullable=True)
    atualizado_em = Column(DateTime, default=now_brt, onupdate=now_brt, nullable=True)


class HistoricoLead(Base):
    __tablename__ = "historico_lead"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("lead.id"), nullable=False)
    status_anterior = Column(String, nullable=True)
    status_novo = Column(String, nullable=True)
    alterado_por = Column(Integer, ForeignKey("usuario.id"), nullable=True)
    alterado_por_label = Column(String, nullable=True)
    data_alteracao = Column(DateTime, default=now_brt, nullable=False)
