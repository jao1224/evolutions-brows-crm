from enum import Enum


class StatusLead(str, Enum):
    lead_captado = "lead_captado"
    lead_aquecido = "lead_aquecido"
    lead_morno = "lead_morno"
    aguardando_pagamento = "aguardando_pagamento"
    pagamento_realizado = "pagamento_realizado"
    nao_convertido = "nao_convertido"
    lead_frio = "lead_frio"


class OrigemLead(str, Enum):
    landing_page = "landing_page"
    manual = "manual"
    stone = "stone"


class PerfilUsuario(str, Enum):
    admin = "admin"
    operacional = "operacional"


class CategoriaCusto(str, Enum):
    local = "local"
    marketing = "marketing"
    palestrante = "palestrante"
    logistica = "logistica"
    outro = "outro"
