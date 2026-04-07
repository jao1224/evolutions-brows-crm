from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class CustoCreate(BaseModel):
    descricao: str
    categoria: str
    valor: Decimal
    data_custo: date
    comprovante_url: Optional[str] = None
    observacoes: Optional[str] = None


class CustoUpdate(BaseModel):
    descricao: Optional[str] = None
    categoria: Optional[str] = None
    valor: Optional[Decimal] = None
    data_custo: Optional[date] = None
    comprovante_url: Optional[str] = None
    observacoes: Optional[str] = None


class CustoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    descricao: str
    categoria: str
    valor: Decimal
    data_custo: date
    comprovante_url: Optional[str]
    observacoes: Optional[str]
    criado_por: Optional[int]
    criado_em: datetime


class CustoListResponse(BaseModel):
    items: List[CustoResponse]
    total: int
    page: int
    page_size: int
