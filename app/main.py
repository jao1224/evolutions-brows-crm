from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.middleware import SlowAPIMiddleware
from slowapi.errors import RateLimitExceeded

from app.config import ALLOWED_ORIGINS
from app.limiter import limiter
from app.routes import auth, usuarios, leads, configuracao, webhook, dashboard, custos

# Desabilita /docs e /redoc em produção via variável de ambiente
import os
_debug = os.getenv("DEBUG", "false").lower() == "true"

app = FastAPI(
    title="CRM Evolutions Brows",
    description="API REST para gestão comercial de eventos",
    version="1.0.0",
    docs_url="/docs" if _debug else None,
    redoc_url="/redoc" if _debug else None,
    openapi_url="/openapi.json" if _debug else None,
    redirect_slashes=False,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(usuarios.router, prefix="/api/usuarios", tags=["usuarios"])
app.include_router(leads.router, prefix="/api/leads", tags=["leads"])
app.include_router(configuracao.router, prefix="/api/configuracao", tags=["configuracao"])
app.include_router(webhook.router, prefix="/api/webhook", tags=["webhook"])
app.include_router(dashboard.router, prefix="/api/dashboard", tags=["dashboard"])
app.include_router(custos.router, prefix="/api/custos", tags=["custos"])


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok"}
