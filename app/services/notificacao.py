import logging

import httpx

from app.config import WHATSAPP_API_URL, WHATSAPP_TOKEN

logger = logging.getLogger(__name__)


def substituir_variaveis(mensagem: str, variaveis: dict) -> str:
    """Substitui {chave} pelo valor correspondente no dict."""
    for chave, valor in variaveis.items():
        mensagem = mensagem.replace(f"{{{chave}}}", str(valor))
    return mensagem


def enviar_mensagem(whatsapp: str, mensagem: str) -> bool:
    """Envia mensagem via WhatsApp API. Retorna True em sucesso, False em falha."""
    if not WHATSAPP_API_URL:
        logger.warning("WHATSAPP_API_URL não configurado. Mensagem não enviada.")
        return False

    try:
        response = httpx.post(
            WHATSAPP_API_URL,
            json={"phone": whatsapp, "message": mensagem},
            headers={"Authorization": f"Bearer {WHATSAPP_TOKEN}"},
        )
        response.raise_for_status()
        return True
    except httpx.HTTPError as e:
        logger.error("Erro ao enviar mensagem WhatsApp: %s", e)
        return False
