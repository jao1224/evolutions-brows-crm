from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, field_validator

from app.models.enums import StatusLead

class LeadCreate(BaseModel):
    nome: str
    whatsapp: str
    email: str
    cidade: Optional[str] = None
    estado: Optional[str] = None
    utm_source: Optional[str] = None
    utm_medium: Optional[str] = None
    utm_campaign: Optional[str] = None

    @field_validator('nome')
    @classmethod
    def nome_max(cls, v: str) -> str:
        if len(v.strip()) < 2:
            raise ValueError('Nome deve ter pelo menos 2 caracteres')
        if len(v) > 150:
            raise ValueError('Nome não pode ter mais de 150 caracteres')
        return v.strip()

    @field_validator('whatsapp')
    @classmethod
    def whatsapp_max(cls, v: str) -> str:
        if len(v) > 20:
            raise ValueError('WhatsApp inválido')
        return v

    @field_validator('email')
    @classmethod
    def email_max(cls, v: str) -> str:
        if len(v) > 254:
            raise ValueError('E-mail inválido')
        return v


class LeadManualCreate(LeadCreate):
    status: StatusLead = StatusLead.lead_captado


class LeadUpdate(BaseModel):
    nome: Optional[str] = None
    status: Optional[StatusLead] = None
    email: Optional[str] = None
    cidade: Optional[str] = None
    estado: Optional[str] = None
    valor_pago: Optional[Decimal] = None
    data_pagamento: Optional[datetime] = None
    observacoes: Optional[str] = None


class LeadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    whatsapp: str
    email: Optional[str] = None
    cidade: Optional[str] = None
    estado: Optional[str] = None
    origem: str
    status: str
    valor_pago: Optional[Decimal] = None
    data_entrada: datetime
    data_pagamento: Optional[datetime] = None
    id_transacao_stone: Optional[str] = None
    utm_source: Optional[str] = None
    utm_medium: Optional[str] = None
    utm_campaign: Optional[str] = None
    criado_por: Optional[int] = None
    atualizado_em: Optional[datetime] = None


class LeadListResponse(BaseModel):
    items: List[LeadResponse]
    total: int
    page: int
    page_size: int


class NotificarRequest(BaseModel):
    mensagem: str


class HistoricoLeadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    lead_id: int
    status_anterior: Optional[str] = None
    status_novo: Optional[str] = None
    alterado_por: Optional[int] = None
    alterado_por_label: Optional[str] = None
    data_alteracao: datetime
