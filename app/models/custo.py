from datetime import datetime
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, Numeric, String
from app.database import Base


class Custo(Base):
    __tablename__ = "custo"

    id = Column(Integer, primary_key=True, index=True)
    descricao = Column(String, nullable=False)
    categoria = Column(String, nullable=False)
    valor = Column(Numeric(10, 2), nullable=False)
    data_custo = Column(Date, nullable=False)
    comprovante_url = Column(String, nullable=True)
    observacoes = Column(String, nullable=True)
    criado_por = Column(Integer, ForeignKey("usuario.id"), nullable=True)
    criado_em = Column(DateTime, default=datetime.utcnow, nullable=False)
