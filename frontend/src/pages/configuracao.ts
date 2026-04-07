// configuracao.ts — Event configuration page (admin only)
import * as api from '../api.js';
import { showToast } from '../components/toast.js';
import type { ConfiguracaoResponse } from '../types.js';

export function renderConfiguracao(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'page-container';
  container.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
  loadConfiguracao(container);
  return container;
}

async function loadConfiguracao(container: HTMLElement): Promise<void> {
  try {
    const config = await api.getConfiguracao();
    renderForm(container, config);
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Erro ao carregar configuração.', 'error');
    container.innerHTML = '<p class="error-msg">Não foi possível carregar a configuração.</p>';
  }
}

function renderForm(container: HTMLElement, config: ConfiguracaoResponse): void {
  container.innerHTML = `
    <div class="page-header">
      <h2>Configuração do Evento</h2>
    </div>
    <div class="form-card">
      <form id="config-form" novalidate>
        <div class="form-group">
          <label>Nome do Evento</label>
          <input type="text" id="cfg-nome" value="${config.nome_evento ?? ''}" />
        </div>
        <div class="form-group">
          <label>Data do Evento</label>
          <input type="date" id="cfg-data" value="${config.data_evento ?? ''}" />
        </div>
        <div class="form-group">
          <label>Capacidade Máxima</label>
          <input type="number" id="cfg-capacidade" value="${config.capacidade_maxima ?? ''}" min="1" />
        </div>
        <div class="form-group">
          <label>Valor do Ingresso (R$)</label>
          <input type="number" id="cfg-valor" value="${config.valor_ingresso ?? ''}" min="0" step="0.01" />
        </div>
        <div class="form-group">
          <label>Vagas Disponíveis</label>
          <input type="text" value="${config.vagas_disponiveis}" readonly class="input-readonly" />
        </div>
        <div class="form-group">
          <label>HMAC Secret (Stone)</label>
          <input type="password" id="cfg-hmac" placeholder="Deixe em branco para não alterar" />
        </div>
        <div class="form-group">
          <label>Origens CORS permitidas</label>
          <input type="text" id="cfg-cors" placeholder="https://seusite.com.br" />
        </div>
        <div class="form-group">
          <label>URL da API WhatsApp</label>
          <input type="text" id="cfg-wa-url" placeholder="https://api.z-api.io/..." />
        </div>
        <div class="form-group">
          <label>Token WhatsApp</label>
          <input type="password" id="cfg-wa-token" placeholder="Deixe em branco para não alterar" />
        </div>
        <div class="form-actions">
          <button type="submit" id="btn-save-config" class="btn btn-primary">Salvar Configuração</button>
        </div>
      </form>
    </div>
  `;

  const form = container.querySelector<HTMLFormElement>('#config-form')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = container.querySelector<HTMLButtonElement>('#btn-save-config')!;
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    const nome_evento = (container.querySelector<HTMLInputElement>('#cfg-nome')!).value.trim() || undefined;
    const data_evento = (container.querySelector<HTMLInputElement>('#cfg-data')!).value || undefined;
    const capVal = (container.querySelector<HTMLInputElement>('#cfg-capacidade')!).value;
    const capacidade_maxima = capVal ? parseInt(capVal) : undefined;
    const valorVal = (container.querySelector<HTMLInputElement>('#cfg-valor')!).value;
    const valor_ingresso = valorVal ? parseFloat(valorVal) : undefined;
    const stone_hmac_secret = (container.querySelector<HTMLInputElement>('#cfg-hmac')!).value || undefined;
    const allowed_origins = (container.querySelector<HTMLInputElement>('#cfg-cors')!).value.trim() || undefined;
    const whatsapp_api_url = (container.querySelector<HTMLInputElement>('#cfg-wa-url')!).value.trim() || undefined;
    const whatsapp_token = (container.querySelector<HTMLInputElement>('#cfg-wa-token')!).value || undefined;

    try {
      await api.updateConfiguracao({
        nome_evento, data_evento, capacidade_maxima, valor_ingresso,
        stone_hmac_secret, allowed_origins, whatsapp_api_url, whatsapp_token,
      });
      showToast('Configuração salva com sucesso!', 'success');
      loadConfiguracao(container);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar configuração.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Salvar Configuração';
    }
  });
}
