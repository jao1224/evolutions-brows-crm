// leads.ts — Leads listing with filters, pagination, CSV export and manual creation
import * as api from '../api.js';
import { showToast } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { formatDate, statusLabel, origemLabel } from '../utils.js';
import type { LeadQueryParams, LeadListResponse, StatusLead } from '../types.js';

const STATUS_OPTIONS: StatusLead[] = [
  'lead_captado', 'lead_aquecido', 'lead_morno',
  'aguardando_pagamento', 'pagamento_realizado',
  'nao_convertido', 'lead_frio',
];

let currentParams: LeadQueryParams = { page: 1, page_size: 20 };
let _ordem: 'asc' | 'desc' = 'desc';
let _refreshTimer: ReturnType<typeof setInterval> | null = null;
const REFRESH_INTERVAL = 30_000; // 30 segundos

function startAutoRefresh(container: HTMLElement): void {
  stopAutoRefresh();
  _refreshTimer = setInterval(() => loadLeads(container, true), REFRESH_INTERVAL);
}

function stopAutoRefresh(): void {
  if (_refreshTimer !== null) {
    clearInterval(_refreshTimer);
    _refreshTimer = null;
  }
}

export function renderLeads(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'page-container';

  container.innerHTML = `
    <div class="page-header">
      <h2>Leads</h2>
      <div class="page-actions">
        <button id="btn-ordem" class="btn btn-secondary" title="Alternar ordem">↓ Mais recentes</button>
        <button id="btn-novo-lead" class="btn btn-primary">+ Novo Lead</button>
        <button id="btn-export-csv" class="btn btn-secondary">Exportar CSV</button>
      </div>
    </div>

    <div class="filters-bar">
      <div class="filter-group" style="flex:2;min-width:180px">
        <label>Buscar por nome</label>
        <input type="text" id="filter-nome" placeholder="Digite o nome..." />
      </div>
      <div class="filter-group">
        <label>Status</label>
        <select id="filter-status"><option value="">Todos</option>${STATUS_OPTIONS.map(s => `<option value="${s}">${statusLabel(s)}</option>`).join('')}</select>
      </div>
      <div class="filter-group">
        <label>Origem</label>
        <select id="filter-origem">
          <option value="">Todas</option>
          <option value="landing_page">Landing Page</option>
          <option value="manual">Manual</option>
          <option value="stone">Stone</option>
        </select>
      </div>
      <div class="filter-group">
        <label>Cidade</label>
        <input type="text" id="filter-cidade" placeholder="Filtrar por cidade..." />
      </div>
      <div class="filter-group">
        <label>Data início</label>
        <input type="date" id="filter-data-inicio" />
      </div>
      <div class="filter-group">
        <label>Data fim</label>
        <input type="date" id="filter-data-fim" />
      </div>
    </div>

    <div id="leads-table-container">
      <div class="loading-state"><div class="spinner"></div></div>
    </div>

    <div id="leads-pagination" class="pagination"></div>
  `;

  // Filters
  const filterStatus = container.querySelector<HTMLSelectElement>('#filter-status')!;
  const filterOrigem = container.querySelector<HTMLSelectElement>('#filter-origem')!;
  const filterCidade = container.querySelector<HTMLInputElement>('#filter-cidade')!;
  const filterNome = container.querySelector<HTMLInputElement>('#filter-nome')!;
  const filterDataInicio = container.querySelector<HTMLInputElement>('#filter-data-inicio')!;
  const filterDataFim = container.querySelector<HTMLInputElement>('#filter-data-fim')!;
  const btnOrdem = container.querySelector<HTMLButtonElement>('#btn-ordem')!;

  const applyFilters = () => {
    currentParams = {
      ...currentParams,
      page: 1,
      status: (filterStatus.value as StatusLead) || undefined,
      origem: (filterOrigem.value as 'landing_page' | 'manual' | 'stone') || undefined,
      cidade: filterCidade.value.trim() || undefined,
      nome: filterNome.value.trim() || undefined,
      data_inicio: filterDataInicio.value || undefined,
      data_fim: filterDataFim.value || undefined,
    };
    loadLeads(container);
  };

  filterStatus.addEventListener('change', applyFilters);
  filterOrigem.addEventListener('change', applyFilters);
  filterCidade.addEventListener('input', debounce(applyFilters, 400));
  filterNome.addEventListener('input', debounce(applyFilters, 400));
  filterDataInicio.addEventListener('change', applyFilters);
  filterDataFim.addEventListener('change', applyFilters);

  btnOrdem.addEventListener('click', () => {
    _ordem = _ordem === 'desc' ? 'asc' : 'desc';
    btnOrdem.textContent = _ordem === 'desc' ? '↓ Mais recentes' : '↑ Mais antigos';
    // Re-renderiza a tabela atual invertendo a ordem sem nova requisição
    const tableContainer = container.querySelector<HTMLDivElement>('#leads-table-container')!;
    const rows = tableContainer.querySelectorAll<HTMLTableRowElement>('tbody tr');
    const tbody = tableContainer.querySelector('tbody')!;
    Array.from(rows).reverse().forEach(r => tbody.appendChild(r));
  });

  // Buttons
  container.querySelector('#btn-novo-lead')!.addEventListener('click', () => openLeadForm(container));
  container.querySelector('#btn-export-csv')!.addEventListener('click', () => exportCSV());

  loadLeads(container);
  startAutoRefresh(container);

  // Para o timer quando o elemento sair do DOM (troca de rota)
  const observer = new MutationObserver(() => {
    if (!document.contains(container)) {
      stopAutoRefresh();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}

async function loadLeads(container: HTMLElement, silent = false): Promise<void> {
  const tableContainer = container.querySelector<HTMLDivElement>('#leads-table-container')!;
  const paginationEl = container.querySelector<HTMLDivElement>('#leads-pagination')!;

  if (!silent) {
    tableContainer.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
  }

  try {
    const data = await api.getLeads(currentParams);
    renderTable(tableContainer, data);
    renderPagination(paginationEl, data, container);
  } catch (err) {
    if (!silent) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar leads.', 'error');
      tableContainer.innerHTML = '<p class="error-msg">Não foi possível carregar os leads.</p>';
    }
  }
}

function renderTable(container: HTMLElement, data: LeadListResponse): void {
  if (data.items.length === 0) {
    container.innerHTML = `
      <div class="state-box">
        <span class="state-box-icon">🔍</span>
        <span class="state-box-text">Nenhum lead encontrado com os filtros aplicados.</span>
      </div>`;
    return;
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'table-wrapper';

  const table = document.createElement('table');
  table.className = 'data-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>Nome</th>
        <th>WhatsApp</th>
        <th>E-mail</th>
        <th>Cidade</th>
        <th>Origem</th>
        <th>Status</th>
        <th>Entrada</th>
      </tr>
    </thead>
    <tbody>
      ${data.items.map(lead => `
        <tr class="clickable-row" data-id="${lead.id}">
          <td><strong>${lead.nome}</strong></td>
          <td>${lead.whatsapp}</td>
          <td>${lead.email ?? '-'}</td>
          <td>${lead.cidade ?? '-'}</td>
          <td>${origemLabel(lead.origem)}</td>
          <td><span class="status-badge status-${lead.status}">${statusLabel(lead.status)}</span></td>
          <td>${formatDate(lead.data_entrada)}</td>
        </tr>
      `).join('')}
    </tbody>
  `;

  table.querySelectorAll<HTMLTableRowElement>('.clickable-row').forEach(row => {
    row.addEventListener('click', () => {
      window.location.hash = `#/leads/${row.dataset['id']}`;
    });
  });

  wrapper.appendChild(table);
  container.innerHTML = '';
  container.appendChild(wrapper);
}

function renderPagination(container: HTMLElement, data: LeadListResponse, pageContainer: HTMLElement): void {
  const totalPages = Math.ceil(data.total / data.page_size);
  if (totalPages <= 1) { container.innerHTML = ''; return; }

  container.innerHTML = `
    <button id="btn-prev" class="btn btn-secondary" ${data.page <= 1 ? 'disabled' : ''}>← Anterior</button>
    <span class="pagination-info">Página ${data.page} de ${totalPages} (${data.total} leads)</span>
    <button id="btn-next" class="btn btn-secondary" ${data.page >= totalPages ? 'disabled' : ''}>Próxima →</button>
  `;

  container.querySelector('#btn-prev')?.addEventListener('click', () => {
    currentParams.page = (currentParams.page ?? 1) - 1;
    loadLeads(pageContainer);
  });
  container.querySelector('#btn-next')?.addEventListener('click', () => {
    currentParams.page = (currentParams.page ?? 1) + 1;
    loadLeads(pageContainer);
  });
}

function openLeadForm(pageContainer: HTMLElement): void {
  const form = document.createElement('form');
  form.noValidate = true;
  form.innerHTML = `
    <div class="form-group">
      <label>Nome *</label>
      <input type="text" id="lead-nome" required />
      <span class="field-error" id="err-nome"></span>
    </div>
    <div class="form-group">
      <label>WhatsApp *</label>
      <input type="text" id="lead-whatsapp" placeholder="11999990001" required />
      <span class="field-error" id="err-whatsapp"></span>
    </div>
    <div class="form-group">
      <label>E-mail</label>
      <input type="email" id="lead-email" />
    </div>
    <div class="form-group">
      <label>Cidade</label>
      <input type="text" id="lead-cidade" />
    </div>
    <div class="form-group">
      <label>Estado</label>
      <input type="text" id="lead-estado" maxlength="2" placeholder="SP" />
    </div>
    <div class="form-group">
      <label>Status</label>
      <select id="lead-status">
        ${STATUS_OPTIONS.map(s => `<option value="${s}">${statusLabel(s)}</option>`).join('')}
      </select>
    </div>
    <div class="form-actions">
      <button type="button" id="btn-cancel-lead" class="btn btn-secondary">Cancelar</button>
      <button type="submit" id="btn-save-lead" class="btn btn-primary">Salvar</button>
    </div>
  `;

  form.querySelector('#btn-cancel-lead')!.addEventListener('click', closeModal);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = (form.querySelector<HTMLInputElement>('#lead-nome')!).value.trim();
    const whatsapp = (form.querySelector<HTMLInputElement>('#lead-whatsapp')!).value.trim();
    const email = (form.querySelector<HTMLInputElement>('#lead-email')!).value.trim();
    const cidade = (form.querySelector<HTMLInputElement>('#lead-cidade')!).value.trim();
    const estado = (form.querySelector<HTMLInputElement>('#lead-estado')!).value.trim();
    const status = (form.querySelector<HTMLSelectElement>('#lead-status')!).value as StatusLead;

    let valid = true;
    const errNome = form.querySelector<HTMLSpanElement>('#err-nome')!;
    const errWhatsapp = form.querySelector<HTMLSpanElement>('#err-whatsapp')!;
    errNome.textContent = '';
    errWhatsapp.textContent = '';

    if (!nome) { errNome.textContent = 'Nome é obrigatório.'; valid = false; }
    if (!whatsapp) { errWhatsapp.textContent = 'WhatsApp é obrigatório.'; valid = false; }
    if (!valid) return;

    const btn = form.querySelector<HTMLButtonElement>('#btn-save-lead')!;
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    try {
      await api.createLeadManual({ nome, whatsapp, email: email || undefined, cidade: cidade || undefined, estado: estado || undefined, status });
      showToast('Lead cadastrado com sucesso!', 'success');
      closeModal();
      loadLeads(pageContainer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar lead.';
      if (msg.includes('409') || msg.toLowerCase().includes('whatsapp')) {
        showToast('WhatsApp já cadastrado na base.', 'error');
      } else {
        showToast(msg, 'error');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Salvar';
    }
  });

  openModal('Novo Lead', form);
}

async function exportCSV(): Promise<void> {
  try {
    const blob = await api.exportLeadsCSV(currentParams);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leads_export_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Erro ao exportar CSV.', 'error');
  }
}

function debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): T {
  let timer: ReturnType<typeof setTimeout>;
  return ((...args: unknown[]) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  }) as T;
}
