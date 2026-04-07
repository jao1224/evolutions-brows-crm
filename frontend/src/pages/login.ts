// login.ts — Login page
import * as api from '../api.js';
import * as auth from '../auth.js';
import { refreshSidebar } from '../main.js';

export function renderLogin(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'login-container';

  container.innerHTML = `
    <div class="login-card">
      <div class="login-card-header">
        <h2>Evolutions Brows</h2>
        <p>Entre com suas credenciais</p>
      </div>
      <form id="login-form" novalidate>
        <div class="form-group">
          <label for="email">E-mail</label>
          <input type="email" id="email" name="email" placeholder="seu@email.com" required autocomplete="email" />
        </div>
        <div class="form-group">
          <label for="senha">Senha</label>
          <input type="password" id="senha" name="senha" placeholder="••••••••" required autocomplete="current-password" />
        </div>
        <div id="login-error" class="login-error" style="display:none"></div>
        <button type="submit" id="login-btn" class="btn-login">
          <span id="login-btn-text">Entrar</span>
          <span id="login-btn-icon">→</span>
        </button>
      </form>
    </div>
  `;

  const form = container.querySelector<HTMLFormElement>('#login-form')!;
  const emailInput = container.querySelector<HTMLInputElement>('#email')!;
  const senhaInput = container.querySelector<HTMLInputElement>('#senha')!;
  const errorEl = container.querySelector<HTMLDivElement>('#login-error')!;
  const submitBtn = container.querySelector<HTMLButtonElement>('#login-btn')!;
  const btnText = container.querySelector<HTMLSpanElement>('#login-btn-text')!;
  const btnIcon = container.querySelector<HTMLSpanElement>('#login-btn-icon')!;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEl.style.display = 'none';

    const email = emailInput.value.trim();
    const senha = senhaInput.value;

    if (!email || !senha) {
      errorEl.textContent = 'Preencha e-mail e senha.';
      errorEl.style.display = 'block';
      return;
    }

    submitBtn.disabled = true;
    btnText.textContent = 'Entrando...';
    btnIcon.textContent = '⏳';

    try {
      const token = await api.login(email, senha);
      localStorage.setItem(auth.TOKEN_KEY, token.access_token);
      const user = await api.getMe();
      auth.setSession(token.access_token, user);
      await refreshSidebar();
      window.location.hash = '#/dashboard';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao fazer login.';
      errorEl.textContent = msg.includes('401') || msg.toLowerCase().includes('credenciais')
        ? 'E-mail ou senha incorretos.'
        : msg;
      errorEl.style.display = 'block';
      emailInput.classList.add('input-error');
      senhaInput.classList.add('input-error');
    } finally {
      submitBtn.disabled = false;
      btnText.textContent = 'Entrar';
      btnIcon.textContent = '→';
    }
  });

  // Remove erro ao digitar
  [emailInput, senhaInput].forEach(el => {
    el.addEventListener('input', () => {
      el.classList.remove('input-error');
      errorEl.style.display = 'none';
    });
  });

  return container;
}
