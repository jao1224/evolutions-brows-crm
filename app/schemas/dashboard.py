from typing import Optional
from pydantic import BaseModel


class DashboardResponse(BaseModel):
    total_leads: int
    leads_por_status: dict[str, int]
    leads_por_origem: dict[str, int]
    receita_acumulada: float
    receita_potencial: float
    total_pagamentos_pendentes: int
    ticket_medio: float
    taxa_conversao: float
    percentual_ocupacao: float
    evolucao_diaria: list[dict]
    tempo_medio_conversao_dias: Optional[float]
    # Resultado financeiro
    total_custos: float
    resultado_financeiro: float  # receita - custos (positivo = lucro, negativo = prejuízo)
