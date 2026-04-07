// custos.ts — Costs management page
import * as api from '../api.js';
import * as auth from '../auth.js';
import { showToast } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { formatCurrency, formatDate } from '../utils.js';
import type { CustoResponse, CustoListResponse, CustoResumoResponse } from '../types.js';

const CATEGORIAS = ['local', 'marketing', 'palestrante', 'logistica', 'outro'];
let currentPage = 1;
const PAGE_SIZE = 20;

export function renderCustos(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'page-container';

  container.innerHTML = `
    <div class="page-header">
      <h2>Controle de Custos</h2>
      <button id="btn-novo-custo" class="btn btn-primary">+ Novo Custo</button>
    </div>
    <div id="resumo-container" class="resumo-section">
      <div class="loading-state"><div class="spinner"></div></div>
    </div>
    <div id="custos-table-container">
      <div class="loading-state"><div class="spinner"></div></div>
    </div>
    <div id="custos-pagination" class="pagination"></div>
  `;

  container.querySelector('#btn-novo-custo')!.addEventListener('click', () => openCustoForm(container));
  loadAll(container);
  return container;
}

async function loadAll(container: HTMLElement): Promise<void> {
  await Promise.all([loadResumo(container), loadCustos(container)]);
}

async function loadResumo(container: HTMLElement): Promise<void> {
  const resumoEl = container.querySelector<HTMLDivElement>('#resumo-container')!;
  try {
    const resumo = await api.getCustosResumo();
    renderResumo(resumoEl, resumo);
  } catch {
    resumoEl.innerHTML = '';
  }
}

function renderResumo(container: HTMLElement, resumo: CustoResumoResponse): void {
  const cats = Object.entries(resumo.por_categoria);
  container.innerHTML = `
    <div class="resumo-card">
      <h3>Resumo por Categoria</h3>
      <div class="resumo-grid">
        ${cats.map(([cat, val]) => `
          <div class="resumo-item">
            <span class="resumo-cat">${cat}</span>
            <span class="resumo-val">${formatCurrency(val)}</span>
          </div>
        `).join('')}
        <div class="resumo-item resumo-total">
          <span class="resumo-cat">Total Geral</span>
          <span class="resumo-val">${formatCurrency(resumo.total_geral)}</span>
        </div>
      </div>
    </div>
  `;
}

async function loadCustos(container: HTMLElement): Promise<void> {
  const tableContainer = container.querySelector<HTMLDivElement>('#custos-table-container')!;
  const paginationEl = container.querySelector<HTMLDivElement>('#custos-pagination')!;
  tableContainer.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';

  try {
    const data = await api.getCustos({ page: currentPage, page_size: PAGE_SIZE });
    renderTable(tableContainer, data.items, container);
    renderPagination(paginationEl, data, container);
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Erro ao carregar custos.', 'error');
    tableContainer.innerHTML = '<p class="error-msg">Não foi possível carregar os custos.</p>';
  }
}

function renderTable(container: HTMLElement, custos: CustoResponse[], pageContainer: HTMLElement): void {
  const isAdmin = auth.getUser()?.perfil === 'admin';

  if (custos.length === 0) {
    container.innerHTML = '<p class="empty-msg">Nenhum custo registrado.</p>';
    return;
  }

  const table = document.createElement('table');
  table.className = 'data-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>Descrição</th><th>Categoria</th><th>Valor</th><th>Data</th><th>Ações</th>
      </tr>
    </thead>
    <tbody>
      ${custos.map(c => `
        <tr data-id="${c.id}">
          <td>${c.descricao}</td>
          <td>${c.categoria}</td>
          <td>${formatCurrency(Number(c.valor))}</td>
          <td>${formatDate(c.data_custo)}</td>
          <td class="actions-cell">
            <button class="btn btn-secondary btn-sm btn-edit-custo" data-id="${c.id}">Editar</button>
            ${isAdmin ? `<button class="btn btn-danger btn-sm btn-del-custo" data-id="${c.id}">Excluir</button>` : ''}
          </td>
        </tr>
      `).join('')}
    </tbody>
  `;

  table.querySelectorAll<HTMLButtonElement>('.btn-edit-custo').forEach(btn => {
    const id = Number(btn.dataset['id']);
    const custo = custos.find(c => c.id === id)!;
    btn.addEventListener('click', () => openCustoForm(pageContainer, custo));
  });

  table.querySelectorAll<HTMLButtonElement>('.btn-del-custo').forEach(btn => {
    const id = Number(btn.dataset['id']);
    btn.addEventListener('click', async () => {
      if (!confirm('Excluir este custo?')) return;
      try {
        await api.deleteCusto(id);
        showToast('Custo excluído.', 'success');
        loadAll(pageContainer);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao excluir.', 'error');
      }
    });
  });

  container.innerHTML = '';
  container.appendChild(table);
}

function renderPagination(container: HTMLElement, data: CustoListResponse, pageContainer: HTMLElement): void {
  const totalPages = Math.ceil(data.total / data.page_size);
  if (totalPages <= 1) { container.innerHTML = ''; return; }

  container.innerHTML = `
    <button id="btn-prev-c" class="btn btn-secondary" ${currentPage <= 1 ? 'disabled' : ''}>← Anterior</button>
    <span class="pagination-info">Página ${currentPage} de ${totalPages}</span>
    <button id="btn-next-c" class="btn btn-secondary" ${currentPage >= totalPages ? 'disabled' : ''}>Próxima →</button>
  `;

  container.querySelector('#btn-prev-c')?.addEventListener('click', () => { currentPage--; loadCustos(pageContainer); });
  container.querySelector('#btn-next-c')?.addEventListener('click', () => { currentPage++; loadCustos(pageContainer); });
}

function openCustoForm(pageContainer: HTMLElement, custo?: CustoResponse): void {
  const isEdit = !!custo;
  const form = document.createElement('form');
  form.innerHTML = `
    <div class="form-group">
      <label>Descrição *</label>
      <input type="text" id="c-desc" value="${custo?.descricao ?? ''}" required />
      <span class="field-error" id="err-desc"></span>
    </div>
    <div class="form-group">
      <label>Categoria *</label>
      <select id="c-cat">
        ${CATEGORIAS.map(c => `<option value="${c}" ${custo?.categoria === c ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Valor (R$) *</label>
      <input type="number" id="c-valor" value="${custo?.valor ?? ''}" min="0" step="0.01" required />
      <span class="field-error" id="err-valor"></span>
    </div>
    <div class="form-group">
      <label>Data</label>
      <input type="date" id="c-data" value="${custo?.data_custo ?? new Date().toISOString().slice(0, 10)}" />
    </div>
    <div class="form-group">
      <label>URL do Comprovante</label>
      <input type="text" id="c-comp" value="${custo?.comprovante_url ?? ''}" placeholder="https://..." />
    </div>
    <div class="form-actions">
      <button type="button" id="btn-cancel-c" class="btn btn-secondary">Cancelar</button>
      <button type="submit" id="btn-save-c" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
    </div>
  `;

  form.querySelector('#btn-cancel-c')!.addEventListener('click', closeModal);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const descricao = (form.querySelector<HTMLInputElement>('#c-desc')!).value.trim();
    const categoria = (form.querySelector<HTMLSelectElement>('#c-cat')!).value;
    const valorStr = (form.querySelector<HTMLInputElement>('#c-valor')!).value;
    const data_custo = (form.querySelector<HTMLInputElement>('#c-data')!).value;
    const comprovante_url = (form.querySelector<HTMLInputElement>('#c-comp')!).value.trim() || undefined;

    let valid = true;
    const errDesc = form.querySelector<HTMLSpanElement>('#err-desc')!;
    const errValor = form.querySelector<HTMLSpanElement>('#err-valor')!;
    errDesc.textContent = ''; errValor.textContent = '';

    if (!descricao) { errDesc.textContent = 'Descrição é obrigatória.'; valid = false; }
    if (!valorStr || parseFloat(valorStr) <= 0) { errValor.textContent = 'Valor deve ser maior que zero.'; valid = false; }
    if (!valid) return;

    const btn = form.querySelector<HTMLButtonElement>('#btn-save-c')!;
    btn.disabled = true;

    try {
      const payload = { descricao, categoria, valor: parseFloat(valorStr), data_custo, comprovante_url };
      if (isEdit) {
        await api.updateCusto(custo!.id, payload);
      } else {
        await api.createCusto(payload);
      }
      showToast(`Custo ${isEdit ? 'atualizado' : 'criado'} com sucesso!`, 'success');
      closeModal();
      currentPage = 1;
      loadAll(pageContainer);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar custo.', 'error');
      btn.disabled = false;
    }
  });

  openModal(isEdit ? 'Editar Custo' : 'Novo Custo', form);
}
