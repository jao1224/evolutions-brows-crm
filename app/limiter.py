from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import REDIS_URL

# Rate limiter com backend Redis — distribuído e persistente entre reinicializações
limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=REDIS_URL,
)
