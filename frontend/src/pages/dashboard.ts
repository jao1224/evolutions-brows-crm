// dashboard.ts — Dashboard with KPI cards and rich charts
import * as api from '../api.js';
import { showToast } from '../components/toast.js';
import { formatCurrency, formatPercent } from '../utils.js';
import type { DashboardResponse } from '../types.js';

const REFRESH_INTERVAL = 30_000;
let _timer: ReturnType<typeof setInterval> | null = null;
let _chartType: 'bar' | 'line' = 'bar';

function startAutoRefresh(container: HTMLElement): void {
  if (_timer) clearInterval(_timer);
  _timer = setInterval(() => loadDashboard(container, true), REFRESH_INTERVAL);
  const obs = new MutationObserver(() => {
    if (!document.contains(container)) {
      if (_timer) { clearInterval(_timer); _timer = null; }
      obs.disconnect();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
}

const COLORS = {
  primary: '#6366f1',
  primaryLight: 'rgba(99,102,241,0.15)',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  info: '#3b82f6',
  purple: '#8b5cf6',
  pink: '#ec4899',
  teal: '#14b8a6',
  orange: '#f97316',
};

const STATUS_COLORS: Record<string, string> = {
  lead_captado: '#3b82f6',
  lead_aquecido: '#f59e0b',
  lead_morno: '#8b5cf6',
  aguardando_pagamento: '#f97316',
  pagamento_realizado: '#10b981',
  nao_convertido: '#ef4444',
  lead_frio: '#6b7280',
};

const STATUS_LABELS: Record<string, string> = {
  lead_captado: 'Captado',
  lead_aquecido: 'Aquecido',
  lead_morno: 'Morno',
  aguardando_pagamento: 'Aguard. Pgto',
  pagamento_realizado: 'Pago',
  nao_convertido: 'Não Convertido',
  lead_frio: 'Frio',
};

const ORIGEM_COLORS: Record<string, string> = {
  landing_page: '#6366f1',
  manual: '#10b981',
  stone: '#f59e0b',
};

const ORIGEM_LABELS: Record<string, string> = {
  landing_page: 'Landing Page',
  manual: 'Manual',
  stone: 'Stone',
};

export function renderDashboard(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'page-container';

  container.innerHTML = `
    <div class="page-header">
      <h2 class="page-title">Dashboard</h2>
      <span class="page-subtitle">Visão geral do CRM</span>
    </div>

    <div id="dashboard-cards" class="kpi-grid">
      ${[1,2,3,4].map(() => `<div class="kpi-card kpi-skeleton"><div class="spinner"></div></div>`).join('')}
    </div>

    <div class="charts-row">
      <div class="chart-card chart-card-wide">
        <div class="chart-card-header">
          <span class="chart-card-title">Evolução Diária de Leads</span>
          <div class="chart-toggle">
            <button class="chart-toggle-btn active" data-type="bar">▐▌ Barras</button>
            <button class="chart-toggle-btn" data-type="line">╱ Linha</button>
          </div>
        </div>
        <canvas id="chart-evolucao" height="220"></canvas>
      </div>
    </div>

    <div class="charts-row charts-row-3">
      <div class="chart-card">
        <div class="chart-card-header">
          <span class="chart-card-title">Leads por Status</span>
        </div>
        <canvas id="chart-status" height="220"></canvas>
        <div id="legend-status" class="chart-legend"></div>
      </div>
      <div class="chart-card">
        <div class="chart-card-header">
          <span class="chart-card-title">Leads por Origem</span>
        </div>
        <canvas id="chart-origem" height="220"></canvas>
        <div id="legend-origem" class="chart-legend"></div>
      </div>
      <div class="chart-card">
        <div class="chart-card-header">
          <span class="chart-card-title">Receita vs Potencial</span>
        </div>
        <canvas id="chart-receita" height="220"></canvas>
      </div>
    </div>
  `;

  loadDashboard(container);
  startAutoRefresh(container);

  // Toggle de tipo de gráfico
  container.querySelectorAll<HTMLButtonElement>('.chart-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _chartType = btn.dataset['type'] as 'bar' | 'line';
      container.querySelectorAll('.chart-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      // Re-renderiza só o gráfico de evolução com os dados já carregados
      const cached = (container as any)._dashData as import('../types.js').DashboardResponse | undefined;
      if (cached) renderLineChart(container, cached);
    });
  });

  return container;
}

async function loadDashboard(container: HTMLElement, silent = false): Promise<void> {
  try {
    const data = await api.getDashboard();
    (container as any)._dashData = data; // cache para o toggle
    renderKPIs(container, data);
    renderLineChart(container, data);
    renderDonutChart(container, '#chart-status', '#legend-status', data.leads_por_status, STATUS_COLORS, STATUS_LABELS);
    renderDonutChart(container, '#chart-origem', '#legend-origem', data.leads_por_origem, ORIGEM_COLORS, ORIGEM_LABELS);
    renderBarChart(container, data);
  } catch (err) {
    if (!silent) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar dashboard.', 'error');
      const cardsEl = container.querySelector('#dashboard-cards');
      if (cardsEl) cardsEl.innerHTML = '<p class="error-msg">Não foi possível carregar os indicadores.</p>';
    }
  }
}

function renderKPIs(container: HTMLElement, data: DashboardResponse): void {
  const el = container.querySelector('#dashboard-cards');
  if (!el) return;

  const kpis = [
    { label: 'Total de Leads', value: String(data.total_leads), icon: '👥', color: 'kpi-blue', sub: `${data.total_pagamentos_pendentes} aguardando pagamento` },
    { label: 'Receita Acumulada', value: formatCurrency(data.receita_acumulada), icon: '💰', color: 'kpi-green', sub: `Potencial: ${formatCurrency(data.receita_potencial)}` },
    { label: 'Taxa de Conversão', value: formatPercent(data.taxa_conversao), icon: '📈', color: 'kpi-purple', sub: `Ticket médio: ${formatCurrency(data.ticket_medio)}` },
    { label: 'Ocupação do Evento', value: formatPercent(data.percentual_ocupacao), icon: '🎟️', color: 'kpi-orange', sub: data.tempo_medio_conversao_dias != null ? `Conversão média: ${data.tempo_medio_conversao_dias.toFixed(1)} dias` : 'Sem dados de conversão' },
  ];

  el.innerHTML = kpis.map(k => `
    <div class="kpi-card ${k.color}">
      <div class="kpi-icon">${k.icon}</div>
      <div class="kpi-body">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value">${k.value}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>
    </div>
  `).join('');

  // Card de resultado financeiro separado (linha inteira)
  const resultado = data.resultado_financeiro;
  const isLucro = resultado >= 0;
  const resultadoEl = el.nextElementSibling as HTMLElement | null;
  const resultadoId = 'dashboard-resultado';
  let resultadoCard = document.getElementById(resultadoId);
  if (!resultadoCard) {
    resultadoCard = document.createElement('div');
    resultadoCard.id = resultadoId;
    el.parentNode?.insertBefore(resultadoCard, el.nextSibling);
  }
  resultadoCard.innerHTML = `
    <div class="resultado-card ${isLucro ? 'resultado-lucro' : 'resultado-prejuizo'}">
      <div class="resultado-icon">${isLucro ? '📈' : '📉'}</div>
      <div class="resultado-body">
        <div class="resultado-label">Resultado Financeiro do Evento</div>
        <div class="resultado-value">${formatCurrency(Math.abs(resultado))}</div>
        <div class="resultado-sub">
          ${isLucro ? 'Lucro' : 'Prejuízo'} — Receita ${formatCurrency(data.receita_acumulada)} · Custos ${formatCurrency(data.total_custos)}
        </div>
      </div>
      <div class="resultado-badge">${isLucro ? '✅ Lucro' : '⚠️ Prejuízo'}</div>
    </div>
  `;
}

function renderLineChart(container: HTMLElement, data: DashboardResponse): void {
  if (_chartType === 'bar') {
    renderBarEvolucao(container, data);
  } else {
    renderLineEvolucao(container, data);
  }
}

function renderBarEvolucao(container: HTMLElement, data: DashboardResponse): void {
  const canvas = container.querySelector<HTMLCanvasElement>('#chart-evolucao');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const points = data.evolucao_diaria;
  const W = canvas.offsetWidth || 700;
  canvas.width = W;
  const H = canvas.height;
  const PAD = { top: 24, right: 16, bottom: 44, left: 52 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  ctx.clearRect(0, 0, W, H);

  if (points.length === 0) {
    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Sem dados para exibir.', W / 2, H / 2);
    return;
  }

  const maxVal = Math.max(...points.map(p => p.total), 1);
  const gridLines = 4;

  // Grid lines
  ctx.strokeStyle = '#f0f0f5';
  ctx.lineWidth = 1;
  for (let i = 0; i <= gridLines; i++) {
    const y = PAD.top + (i / gridLines) * cH;
    ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + cW, y); ctx.stroke();
    ctx.fillStyle = '#9ca3af';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(maxVal - (i / gridLines) * maxVal)), PAD.left - 8, y + 4);
  }

  // Barras
  const n = points.length;
  const totalGap = cW * 0.3;
  const barW = (cW - totalGap) / n;
  const gap = totalGap / Math.max(n - 1, 1);

  // Mostra no máximo 10 labels no eixo X
  const labelStep = Math.max(1, Math.ceil(n / 10));

  points.forEach((p, i) => {
    const x = PAD.left + i * (barW + gap);
    const barH = (p.total / maxVal) * cH;
    const y = PAD.top + cH - barH;

    // Gradiente por barra
    const grad = ctx.createLinearGradient(0, y, 0, PAD.top + cH);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(1, 'rgba(99,102,241,0.4)');

    // Barra com topo arredondado
    const r = Math.min(5, barW / 2, barH);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + barW - r, y);
    ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
    ctx.lineTo(x + barW, PAD.top + cH);
    ctx.lineTo(x, PAD.top + cH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Valor em cima da barra (só se couber)
    if (barW > 20) {
      ctx.fillStyle = '#374151';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(p.total), x + barW / 2, y - 5);
    }

    // Label data no eixo X
    if (i % labelStep === 0 || i === n - 1) {
      ctx.fillStyle = '#9ca3af';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.data.slice(5), x + barW / 2, H - 10);
    }
  });
}

function renderLineEvolucao(container: HTMLElement, data: DashboardResponse): void {
  const canvas = container.querySelector<HTMLCanvasElement>('#chart-evolucao');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const points = data.evolucao_diaria;
  const W = canvas.offsetWidth || 700;
  canvas.width = W;
  const H = canvas.height;
  const PAD = { top: 24, right: 24, bottom: 44, left: 52 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  ctx.clearRect(0, 0, W, H);

  if (points.length === 0) {
    ctx.fillStyle = '#9ca3af'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Sem dados para exibir.', W / 2, H / 2);
    return;
  }

  const maxVal = Math.max(...points.map(p => p.total), 1);
  const xOf = (i: number) => PAD.left + (i / Math.max(points.length - 1, 1)) * cW;
  const yOf = (v: number) => PAD.top + cH - (v / maxVal) * cH;

  // Grid
  ctx.strokeStyle = '#f0f0f5'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = PAD.top + (i / 4) * cH;
    ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + cW, y); ctx.stroke();
    ctx.fillStyle = '#9ca3af'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(maxVal - (i / 4) * maxVal)), PAD.left - 8, y + 4);
  }

  // Área preenchida
  const grad = ctx.createLinearGradient(0, PAD.top, 0, PAD.top + cH);
  grad.addColorStop(0, 'rgba(99,102,241,0.2)');
  grad.addColorStop(1, 'rgba(99,102,241,0)');
  ctx.beginPath();
  ctx.moveTo(xOf(0), yOf(points[0].total));
  points.forEach((p, i) => { if (i > 0) ctx.lineTo(xOf(i), yOf(p.total)); });
  ctx.lineTo(xOf(points.length - 1), PAD.top + cH);
  ctx.lineTo(xOf(0), PAD.top + cH);
  ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();

  // Linha
  ctx.beginPath(); ctx.strokeStyle = COLORS.primary; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  points.forEach((p, i) => { i === 0 ? ctx.moveTo(xOf(i), yOf(p.total)) : ctx.lineTo(xOf(i), yOf(p.total)); });
  ctx.stroke();

  // Pontos
  points.forEach((p, i) => {
    ctx.beginPath(); ctx.arc(xOf(i), yOf(p.total), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.strokeStyle = COLORS.primary; ctx.lineWidth = 2; ctx.stroke();
  });

  // Labels X
  const step = Math.max(1, Math.ceil(points.length / 8));
  ctx.fillStyle = '#9ca3af'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
  points.forEach((p, i) => {
    if (i % step === 0 || i === points.length - 1)
      ctx.fillText(p.data.slice(5), xOf(i), H - 10);
  });
}

function renderDonutChart(
  container: HTMLElement,
  canvasSelector: string,
  legendSelector: string,
  dataMap: Record<string, number>,
  colorMap: Record<string, string>,
  labelMap: Record<string, string>
): void {
  const canvas = container.querySelector<HTMLCanvasElement>(canvasSelector);
  const legendEl = container.querySelector<HTMLElement>(legendSelector);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.offsetWidth || 280;
  canvas.width = W;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const entries = Object.entries(dataMap).filter(([, v]) => v > 0);
  const total = entries.reduce((s, [, v]) => s + v, 0);

  if (total === 0) {
    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Sem dados', W / 2, H / 2);
    return;
  }

  const cx = W / 2;
  const cy = H / 2 - 10;
  const outerR = Math.min(cx, cy) - 10;
  const innerR = outerR * 0.55;
  let angle = -Math.PI / 2;

  const fallbackColors = [COLORS.primary, COLORS.success, COLORS.warning, COLORS.danger, COLORS.info, COLORS.purple, COLORS.pink, COLORS.teal];

  entries.forEach(([key, val], idx) => {
    const slice = (val / total) * Math.PI * 2;
    const color = colorMap[key] ?? fallbackColors[idx % fallbackColors.length];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, angle, angle + slice);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    angle += slice;
  });

  // Donut hole
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();

  // Center text
  ctx.fillStyle = '#374151';
  ctx.font = `bold 20px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(total), cx, cy + 4);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '11px sans-serif';
  ctx.fillText('total', cx, cy + 18);

  // Legend
  if (legendEl) {
    legendEl.innerHTML = entries.map(([key, val], idx) => {
      const color = colorMap[key] ?? fallbackColors[idx % fallbackColors.length];
      const pct = ((val / total) * 100).toFixed(1);
      return `<div class="legend-item">
        <span class="legend-dot" style="background:${color}"></span>
        <span class="legend-label">${labelMap[key] ?? key}</span>
        <span class="legend-value">${val} <span class="legend-pct">(${pct}%)</span></span>
      </div>`;
    }).join('');
  }
}

function renderBarChart(container: HTMLElement, data: DashboardResponse): void {
  const canvas = container.querySelector<HTMLCanvasElement>('#chart-receita');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.offsetWidth || 280;
  canvas.width = W;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const bars = [
    { label: 'Acumulada', value: data.receita_acumulada, color: COLORS.success },
    { label: 'Potencial', value: data.receita_potencial, color: COLORS.primary },
    { label: 'Ticket Médio', value: data.ticket_medio, color: COLORS.warning },
  ];

  const maxVal = Math.max(...bars.map(b => b.value), 1);
  const PAD = { top: 20, right: 16, bottom: 48, left: 16 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;
  const barW = (cW / bars.length) * 0.55;
  const gap = (cW / bars.length) * 0.45;

  // Grid lines
  ctx.strokeStyle = '#f0f0f5';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = PAD.top + (i / 4) * cH;
    ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(W - PAD.right, y); ctx.stroke();
  }

  bars.forEach((bar, i) => {
    const x = PAD.left + i * (barW + gap) + gap / 2;
    const barH = (bar.value / maxVal) * cH;
    const y = PAD.top + cH - barH;

    // Bar with rounded top
    const r = 6;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + barW - r, y);
    ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
    ctx.lineTo(x + barW, PAD.top + cH);
    ctx.lineTo(x, PAD.top + cH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = bar.color;
    ctx.fill();

    // Value on top
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    const valStr = bar.value >= 1000 ? `R$${(bar.value / 1000).toFixed(1)}k` : `R$${bar.value.toFixed(0)}`;
    ctx.fillText(valStr, x + barW / 2, y - 6);

    // Label below
    ctx.fillStyle = '#6b7280';
    ctx.font = '11px sans-serif';
    ctx.fillText(bar.label, x + barW / 2, PAD.top + cH + 18);
  });
}
