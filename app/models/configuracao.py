from datetime import datetime
from sqlalchemy import Column, Date, DateTime, Integer, Numeric, String
from app.database import Base


class Configuracao(Base):
    __tablename__ = "configuracao"

    id = Column(Integer, primary_key=True, index=True)
    nome_evento = Column(String, nullable=True)
    data_evento = Column(Date, nullable=True)
    capacidade_maxima = Column(Integer, nullable=True)
    valor_ingresso = Column(Numeric(10, 2), nullable=True)
    stone_hmac_secret = Column(String, nullable=True)
    allowed_origins = Column(String, nullable=True)
    whatsapp_api_url = Column(String, nullable=True)
    whatsapp_token = Column(String, nullable=True)
    atualizado_em = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=True)
