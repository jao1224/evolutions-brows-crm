"""
Cache Redis simples para respostas custosas (ex: dashboard).
Usa redis-py com serialização JSON.
"""
import json
import logging
from typing import Any, Optional

import redis

from app.config import REDIS_URL

logger = logging.getLogger(__name__)

_client: Optional[redis.Redis] = None


def get_redis() -> Optional[redis.Redis]:
    """Retorna cliente Redis, ou None se indisponível."""
    global _client
    if _client is None:
        try:
            _client = redis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=2)
            _client.ping()
        except Exception as e:
            logger.warning(f"Redis indisponível: {e}. Cache desabilitado.")
            _client = None
    return _client


def cache_get(key: str) -> Optional[Any]:
    """Busca valor no cache. Retorna None se não encontrado ou Redis offline."""
    r = get_redis()
    if r is None:
        return None
    try:
        value = r.get(key)
        return json.loads(value) if value else None
    except Exception as e:
        logger.warning(f"Erro ao ler cache [{key}]: {e}")
        return None


def cache_set(key: str, value: Any, ttl: int) -> None:
    """Salva valor no cache com TTL em segundos. Falha silenciosamente."""
    r = get_redis()
    if r is None:
        return
    try:
        r.setex(key, ttl, json.dumps(value, default=str))
    except Exception as e:
        logger.warning(f"Erro ao salvar cache [{key}]: {e}")


def cache_delete(key: str) -> None:
    """Remove chave do cache."""
    r = get_redis()
    if r is None:
        return
    try:
        r.delete(key)
    except Exception as e:
        logger.warning(f"Erro ao deletar cache [{key}]: {e}")
