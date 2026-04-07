import json

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.dependencies import get_db
from app.models.configuracao import Configuracao
from app.config import STONE_HMAC_SECRET
from app.services import stone as stone_service

router = APIRouter()


@router.post("/stone")
async def webhook_stone(request: Request, db: Session = Depends(get_db)):
    body = await request.body()
    signature = request.headers.get("X-Stone-Signature", "")

    config = db.query(Configuracao).first()
    secret = (config.stone_hmac_secret if config and config.stone_hmac_secret else None) or STONE_HMAC_SECRET

    if not secret:
        raise HTTPException(status_code=503, detail="Webhook Stone não configurado")

    if not stone_service.validar_assinatura_stone(body, signature, secret):
        raise HTTPException(status_code=401, detail="Assinatura inválida")

    payload = json.loads(body)
    result = stone_service.processar_pagamento(payload, db)
    return result

