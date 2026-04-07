from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import cast, Date, func
from sqlalchemy.orm import Session

from app.cache import cache_get, cache_set
from app.config import DASHBOARD_CACHE_TTL
from app.database import get_db
from app.dependencies import get_current_user
from app.models.configuracao import Configuracao
from app.models.custo import Custo
from app.models.lead import Lead, now_brt
from app.models.enums import StatusLead
from app.schemas.dashboard import DashboardResponse

router = APIRouter()


@router.get("", response_model=DashboardResponse)
def get_dashboard(
    data_inicio: Optional[date] = None,
    data_fim: Optional[date] = None,
    db: Session = Depends(get_db),
    _current_user=Depends(get_current_user),
):
    # Tenta retornar do cache Redis (TTL configurável via DASHBOARD_CACHE_TTL)
    cache_key = f"dashboard:{data_inicio}:{data_fim}"
    cached = cache_get(cache_key)
    if cached:
        return DashboardResponse(**cached)

    query = db.query(Lead)
    if data_inicio:
        query = query.filter(Lead.data_entrada >= datetime.combine(data_inicio, datetime.min.time()))
    if data_fim:
        query = query.filter(Lead.data_entrada <= datetime.combine(data_fim, datetime.max.time()))

    total_leads = query.count()

    status_rows = (
        query.with_entities(Lead.status, func.count(Lead.id))
        .group_by(Lead.status).all()
    )
    leads_por_status = {row[0]: row[1] for row in status_rows}

    origem_rows = (
        query.with_entities(Lead.origem, func.count(Lead.id))
        .group_by(Lead.origem).all()
    )
    leads_por_origem = {row[0]: row[1] for row in origem_rows}

    receita_result = (
        query.filter(Lead.status == StatusLead.pagamento_realizado)
        .with_entities(func.sum(Lead.valor_pago)).scalar()
    )
    receita_acumulada = float(receita_result or 0)
    count_convertidos = leads_por_status.get(StatusLead.pagamento_realizado, 0)

    config = db.query(Configuracao).first()
    valor_ingresso = float(config.valor_ingresso or 0) if config else 0.0
    leads_ativos_statuses = {
        StatusLead.lead_captado, StatusLead.lead_aquecido,
        StatusLead.lead_morno, StatusLead.aguardando_pagamento,
    }
    count_ativos = sum(leads_por_status.get(s, 0) for s in leads_ativos_statuses)
    receita_potencial = count_ativos * valor_ingresso

    total_pagamentos_pendentes = leads_por_status.get(StatusLead.aguardando_pagamento, 0)
    ticket_medio = receita_acumulada / count_convertidos if count_convertidos > 0 else 0.0
    taxa_conversao = (count_convertidos / total_leads * 100) if total_leads > 0 else 0.0

    capacidade_maxima = config.capacidade_maxima if config and config.capacidade_maxima else 0
    percentual_ocupacao = (count_convertidos / capacidade_maxima * 100) if capacidade_maxima > 0 else 0.0

    trinta_dias_atras = now_brt() - timedelta(days=30)
    evolucao_rows = (
        db.query(cast(Lead.data_entrada, Date), func.count(Lead.id))
        .filter(Lead.data_entrada >= trinta_dias_atras)
        .group_by(cast(Lead.data_entrada, Date))
        .order_by(cast(Lead.data_entrada, Date)).all()
    )
    evolucao_diaria = [{"data": str(row[0]), "total": row[1]} for row in evolucao_rows]

    leads_convertidos = query.filter(
        Lead.status == StatusLead.pagamento_realizado,
        Lead.data_pagamento.isnot(None),
    ).all()
    if leads_convertidos:
        total_dias = sum(
            (lead.data_pagamento - lead.data_entrada).days for lead in leads_convertidos
        )
        tempo_medio_conversao_dias = total_dias / len(leads_convertidos)
    else:
        tempo_medio_conversao_dias = None

    # Resultado financeiro
    total_custos = float(db.query(func.sum(Custo.valor)).scalar() or 0)
    resultado_financeiro = receita_acumulada - total_custos

    result = DashboardResponse(
        total_leads=total_leads,
        leads_por_status=leads_por_status,
        leads_por_origem=leads_por_origem,
        receita_acumulada=receita_acumulada,
        receita_potencial=receita_potencial,
        total_pagamentos_pendentes=total_pagamentos_pendentes,
        ticket_medio=ticket_medio,
        taxa_conversao=taxa_conversao,
        percentual_ocupacao=percentual_ocupacao,
        evolucao_diaria=evolucao_diaria,
        tempo_medio_conversao_dias=tempo_medio_conversao_dias,
        total_custos=total_custos,
        resultado_financeiro=resultado_financeiro,
    )

    cache_set(cache_key, result.model_dump(), DASHBOARD_CACHE_TTL)
    return result
