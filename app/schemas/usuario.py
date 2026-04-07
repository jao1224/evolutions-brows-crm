from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class UsuarioCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: str
    email: str
    senha: str
    perfil: str = "operacional"


class UsuarioUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: Optional[str] = None
    email: Optional[str] = None
    perfil: Optional[str] = None
    ativo: Optional[bool] = None


class UsuarioResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: Optional[str]
    email: str
    perfil: str
    ativo: bool
    criado_em: datetime


class LoginRequest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: str
    senha: str


class TokenResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
