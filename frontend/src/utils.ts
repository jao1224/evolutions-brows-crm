// utils.ts — Formatting utilities

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

export function formatDate(isoString: string): string {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleDateString('pt-BR');
}

export function formatDateTime(isoString: string): string {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString('pt-BR');
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    lead_captado: 'Captado',
    lead_aquecido: 'Aquecido',
    lead_morno: 'Morno',
    aguardando_pagamento: 'Aguard. Pagamento',
    pagamento_realizado: 'Pago',
    nao_convertido: 'Não Convertido',
    lead_frio: 'Frio',
  };
  return labels[status] ?? status;
}

export function origemLabel(origem: string): string {
  const labels: Record<string, string> = {
    landing_page: 'Landing Page',
    manual: 'Manual',
    stone: 'Stone',
  };
  return labels[origem] ?? origem;
}
