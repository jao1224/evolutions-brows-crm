// lead-detail.ts — Lead detail page with history, status edit and WhatsApp notification
import * as api from '../api.js';
import { showToast } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { formatDate, formatDateTime, statusLabel, origemLabel, formatCurrency } from '../utils.js';
import type { StatusLead } from '../types.js';

const STATUS_OPTIONS: StatusLead[] = [
  'lead_captado', 'lead_aquecido', 'lead_morno',
  'aguardando_pagamento', 'pagamento_realizado',
  'nao_convertido', 'lead_frio',
];

export function renderLeadDetail(id: number): HTMLElement {
  const container = document.createElement('div');
  container.className = 'page-container';
  container.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';

  loadLeadDetail(container, id);
  return container;
}

async function loadLeadDetail(container: HTMLElement, id: number): Promise<void> {
  try {
    const [lead, historico] = await Promise.all([
      api.getLead(id),
      api.getLeadHistorico(id),
    ]);

    const sorted = [...historico].sort((a, b) =>
      new Date(a.data_alteracao).getTime() - new Date(b.data_alteracao).getTime()
    );

    container.innerHTML = `
      <div class="page-header">
        <div style="display:flex;align-items:center;gap:12px">
          <a href="#/leads" class="btn btn-secondary btn-sm">← Voltar</a>
          <h2>${lead.nome}</h2>
          <span class="status-badge status-${lead.status}">${statusLabel(lead.status)}</span>
        </div>
        <div class="page-actions">
          <button id="btn-notificar" class="btn btn-primary">📱 Notificar WhatsApp</button>
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-card">
          <h3>Dados do Lead</h3>
          <dl class="detail-list">
            <dt>WhatsApp</dt><dd>${lead.whatsapp}</dd>
            <dt>E-mail</dt><dd>${lead.email ?? '-'}</dd>
            <dt>Cidade / UF</dt><dd>${[lead.cidade, lead.estado].filter(Boolean).join(' / ') || '-'}</dd>
            <dt>Origem</dt><dd>${origemLabel(lead.origem)}</dd>
            <dt>Valor Pago</dt><dd>${lead.valor_pago != null ? formatCurrency(Number(lead.valor_pago)) : '-'}</dd>
            <dt>Data Entrada</dt><dd>${formatDate(lead.data_entrada)}</dd>
            <dt>Data Pagamento</dt><dd>${lead.data_pagamento ? formatDate(lead.data_pagamento) : '-'}</dd>
            <dt>Transação Stone</dt><dd>${lead.id_transacao_stone ?? '-'}</dd>
            ${lead.utm_source ? `<dt>UTM Source</dt><dd>${lead.utm_source}</dd>` : ''}
            ${lead.utm_medium ? `<dt>UTM Medium</dt><dd>${lead.utm_medium}</dd>` : ''}
            ${lead.utm_campaign ? `<dt>UTM Campaign</dt><dd>${lead.utm_campaign}</dd>` : ''}
          </dl>
        </div>

        <div class="detail-card">
          <h3>Alterar Status</h3>
          <form id="status-form">
            <div class="form-group">
              <label>Novo Status</label>
              <select id="select-status">
                ${STATUS_OPTIONS.map(s => `<option value="${s}" ${s === lead.status ? 'selected' : ''}>${statusLabel(s)}</option>`).join('')}
              </select>
            </div>
            <button type="submit" id="btn-save-status" class="btn btn-primary" style="width:100%;margin-top:4px">Salvar Status</button>
          </form>
        </div>
      </div>

      <div class="detail-card">
        <h3>Histórico de Status</h3>
        ${sorted.length === 0
          ? `<div class="state-box"><span class="state-box-icon">📋</span><span class="state-box-text">Nenhuma alteração registrada.</span></div>`
          : `<div class="table-wrapper"><table class="data-table">
            <thead><tr><th>De</th><th>Para</th><th>Por</th><th>Data</th></tr></thead>
            <tbody>
              ${sorted.map(h => `
                <tr>
                  <td>${h.status_anterior ? `<span class="status-badge status-${h.status_anterior}">${statusLabel(h.status_anterior)}</span>` : '-'}</td>
                  <td>${h.status_novo ? `<span class="status-badge status-${h.status_novo}">${statusLabel(h.status_novo)}</span>` : '-'}</td>
                  <td>${h.alterado_por_label ?? (h.alterado_por ? `#${h.alterado_por}` : '-')}</td>
                  <td>${formatDateTime(h.data_alteracao)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>`
        }
      </div>
    `;

    // Status form
    const statusForm = container.querySelector<HTMLFormElement>('#status-form')!;
    statusForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newStatus = (container.querySelector<HTMLSelectElement>('#select-status')!).value as StatusLead;
      const btn = container.querySelector<HTMLButtonElement>('#btn-save-status')!;
      btn.disabled = true;
      btn.textContent = 'Salvando...';
      try {
        await api.updateLead(id, { status: newStatus });
        showToast('Status atualizado com sucesso!', 'success');
        loadLeadDetail(container, id);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao atualizar status.', 'error');
        btn.disabled = false;
        btn.textContent = 'Salvar Status';
      }
    });

    // WhatsApp notification
    container.querySelector('#btn-notificar')!.addEventListener('click', () => {
      openNotificarModal(id, lead.nome);
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao carregar lead.';
    if (msg.includes('404') || msg.toLowerCase().includes('não encontrado')) {
      container.innerHTML = `
        <div class="page-container">
          <p class="error-msg">Lead não encontrado.</p>
          <a href="#/leads" class="btn btn-secondary">← Voltar para Leads</a>
        </div>
      `;
    } else {
      showToast(msg, 'error');
      container.innerHTML = `<p class="error-msg">${msg}</p><a href="#/leads" class="btn btn-secondary">← Voltar</a>`;
    }
  }
}

function openNotificarModal(leadId: number, leadNome: string): void {
  const form = document.createElement('form');
  form.innerHTML = `
    <div class="form-group">
      <label>Mensagem</label>
      <textarea id="msg-text" rows="4" placeholder="Olá {nome}, ..." style="width:100%"></textarea>
      <small>Use {nome} para inserir o nome do lead.</small>
    </div>
    <div class="form-actions">
      <button type="button" id="btn-cancel-msg" class="btn btn-secondary">Cancelar</button>
      <button type="submit" id="btn-send-msg" class="btn btn-primary">Enviar</button>
    </div>
  `;

  form.querySelector('#btn-cancel-msg')!.addEventListener('click', closeModal);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mensagem = (form.querySelector<HTMLTextAreaElement>('#msg-text')!).value.trim();
    if (!mensagem) return;

    const btn = form.querySelector<HTMLButtonElement>('#btn-send-msg')!;
    btn.disabled = true;
    btn.textContent = 'Enviando...';

    try {
      await api.notificarLead(leadId, mensagem);
      showToast(`Mensagem enviada para ${leadNome}!`, 'success');
      closeModal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar.';
      if (msg.includes('502')) {
        showToast('Falha ao enviar mensagem. Tente novamente.', 'error');
      } else {
        showToast(msg, 'error');
      }
      btn.disabled = false;
      btn.textContent = 'Enviar';
    }
  });

  openModal(`Notificar: ${leadNome}`, form);
}
