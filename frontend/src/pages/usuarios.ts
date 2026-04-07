// usuarios.ts — Users management page (admin only)
import * as api from '../api.js';
import { showToast } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import type { UsuarioResponse, PerfilUsuario } from '../types.js';

export function renderUsuarios(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'page-container';

  container.innerHTML = `
    <div class="page-header">
      <h2>Usuários</h2>
      <button id="btn-novo-usuario" class="btn btn-primary">+ Novo Usuário</button>
    </div>
    <div id="usuarios-table-container">
      <div class="loading-state"><div class="spinner"></div></div>
    </div>
  `;

  container.querySelector('#btn-novo-usuario')!.addEventListener('click', () => openUsuarioForm(container));
  loadUsuarios(container);
  return container;
}

async function loadUsuarios(container: HTMLElement): Promise<void> {
  const tableContainer = container.querySelector<HTMLDivElement>('#usuarios-table-container')!;
  tableContainer.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';

  try {
    const usuarios = await api.getUsuarios();
    renderTable(tableContainer, usuarios, container);
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Erro ao carregar usuários.', 'error');
    tableContainer.innerHTML = '<p class="error-msg">Não foi possível carregar os usuários.</p>';
  }
}

function renderTable(container: HTMLElement, usuarios: UsuarioResponse[], pageContainer: HTMLElement): void {
  if (usuarios.length === 0) {
    container.innerHTML = '<p class="empty-msg">Nenhum usuário encontrado.</p>';
    return;
  }

  const table = document.createElement('table');
  table.className = 'data-table';
  table.innerHTML = `
    <thead>
      <tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Status</th><th>Ações</th></tr>
    </thead>
    <tbody>
      ${usuarios.map(u => `
        <tr data-id="${u.id}">
          <td>${u.nome ?? '-'}</td>
          <td>${u.email}</td>
          <td>${u.perfil}</td>
          <td><span class="badge ${u.ativo ? 'badge-success' : 'badge-danger'}">${u.ativo ? 'Ativo' : 'Inativo'}</span></td>
          <td class="actions-cell">
            <button class="btn btn-secondary btn-sm btn-edit" data-id="${u.id}">Editar</button>
            ${u.ativo ? `<button class="btn btn-danger btn-sm btn-deactivate" data-id="${u.id}">Desativar</button>` : ''}
          </td>
        </tr>
      `).join('')}
    </tbody>
  `;

  table.querySelectorAll<HTMLButtonElement>('.btn-edit').forEach(btn => {
    const id = Number(btn.dataset['id']);
    const user = usuarios.find(u => u.id === id)!;
    btn.addEventListener('click', () => openUsuarioForm(pageContainer, user));
  });

  table.querySelectorAll<HTMLButtonElement>('.btn-deactivate').forEach(btn => {
    const id = Number(btn.dataset['id']);
    btn.addEventListener('click', async () => {
      if (!confirm('Desativar este usuário?')) return;
      try {
        await api.deleteUsuario(id);
        showToast('Usuário desativado.', 'success');
        loadUsuarios(pageContainer);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao desativar.', 'error');
      }
    });
  });

  container.innerHTML = '';
  container.appendChild(table);
}

function openUsuarioForm(pageContainer: HTMLElement, usuario?: UsuarioResponse): void {
  const isEdit = !!usuario;
  const form = document.createElement('form');
  form.innerHTML = `
    <div class="form-group">
      <label>Nome</label>
      <input type="text" id="u-nome" value="${usuario?.nome ?? ''}" />
    </div>
    <div class="form-group">
      <label>E-mail *</label>
      <input type="email" id="u-email" value="${usuario?.email ?? ''}" required />
      <span class="field-error" id="err-email"></span>
    </div>
    ${!isEdit ? `
    <div class="form-group">
      <label>Senha *</label>
      <input type="password" id="u-senha" required />
      <span class="field-error" id="err-senha"></span>
    </div>` : ''}
    <div class="form-group">
      <label>Perfil</label>
      <select id="u-perfil">
        <option value="operacional" ${usuario?.perfil === 'operacional' ? 'selected' : ''}>Operacional</option>
        <option value="admin" ${usuario?.perfil === 'admin' ? 'selected' : ''}>Admin</option>
      </select>
    </div>
    <div class="form-actions">
      <button type="button" id="btn-cancel-u" class="btn btn-secondary">Cancelar</button>
      <button type="submit" id="btn-save-u" class="btn btn-primary">${isEdit ? 'Salvar' : 'Criar'}</button>
    </div>
  `;

  form.querySelector('#btn-cancel-u')!.addEventListener('click', closeModal);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = (form.querySelector<HTMLInputElement>('#u-nome')!).value.trim();
    const email = (form.querySelector<HTMLInputElement>('#u-email')!).value.trim();
    const perfil = (form.querySelector<HTMLSelectElement>('#u-perfil')!).value as PerfilUsuario;

    const errEmail = form.querySelector<HTMLSpanElement>('#err-email')!;
    errEmail.textContent = '';
    if (!email) { errEmail.textContent = 'E-mail é obrigatório.'; return; }

    const btn = form.querySelector<HTMLButtonElement>('#btn-save-u')!;
    btn.disabled = true;

    try {
      if (isEdit) {
        await api.updateUsuario(usuario!.id, { nome: nome || undefined, email, perfil });
      } else {
        const senha = (form.querySelector<HTMLInputElement>('#u-senha')!).value;
        const errSenha = form.querySelector<HTMLSpanElement>('#err-senha')!;
        if (!senha) { errSenha.textContent = 'Senha é obrigatória.'; btn.disabled = false; return; }
        await api.createUsuario({ nome, email, senha, perfil });
      }
      showToast(`Usuário ${isEdit ? 'atualizado' : 'criado'} com sucesso!`, 'success');
      closeModal();
      loadUsuarios(pageContainer);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar usuário.', 'error');
      btn.disabled = false;
    }
  });

  openModal(isEdit ? 'Editar Usuário' : 'Novo Usuário', form);
}
