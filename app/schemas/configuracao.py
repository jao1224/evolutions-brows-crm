from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, ConfigDict


class ConfiguracaoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome_evento: Optional[str] = None
    data_evento: Optional[date] = None
    capacidade_maxima: Optional[int] = None
    valor_ingresso: Optional[Decimal] = None
    atualizado_em: Optional[datetime] = None
    vagas_disponiveis: int


class ConfiguracaoUpdate(BaseModel):
    nome_evento: Optional[str] = None
    data_evento: Optional[date] = None
    capacidade_maxima: Optional[int] = None
    valor_ingresso: Optional[Decimal] = None
    stone_hmac_secret: Optional[str] = None
    allowed_origins: Optional[str] = None
    whatsapp_api_url: Optional[str] = None
    whatsapp_token: Optional[str] = None
