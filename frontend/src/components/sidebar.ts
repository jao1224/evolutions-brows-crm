// sidebar.ts — Sidebar navigation component
import * as auth from '../auth.js';
import type { UsuarioResponse } from '../types.js';

interface NavItem {
  label: string;
  hash: string;
  icon: string;
  adminOnly: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard',    hash: '#/dashboard',   icon: '📊', adminOnly: false },
  { label: 'Leads',        hash: '#/leads',        icon: '👥', adminOnly: false },
  { label: 'Custos',       hash: '#/custos',       icon: '💸', adminOnly: false },
  { label: 'Usuários',     hash: '#/usuarios',     icon: '🔑', adminOnly: true },
  { label: 'Configuração', hash: '#/configuracao', icon: '⚙️', adminOnly: true },
];

let sidebarEl: HTMLElement | null = null;

export function renderSidebar(user: UsuarioResponse): HTMLElement {
  const nav = document.createElement('nav');
  nav.id = 'sidebar';
  nav.className = 'sidebar';

  // Brand
  nav.innerHTML = `
    <div class="sidebar-brand">
      <div class="sidebar-brand-name">Evolutions Brows</div>
      <div class="sidebar-brand-sub">Painel Comercial</div>
    </div>

    <div class="sidebar-user">
      <div class="sidebar-avatar">${(user.nome ?? user.email).charAt(0).toUpperCase()}</div>
      <div class="sidebar-user-info">
        <span class="sidebar-user-name">${user.nome ?? user.email}</span>
        <span class="sidebar-user-perfil">${user.perfil === 'admin' ? 'Administrador' : 'Operacional'}</span>
      </div>
    </div>

    <ul class="sidebar-nav" id="sidebar-nav-list"></ul>

    <div class="sidebar-footer">
      <button class="sidebar-logout" id="sidebar-logout-btn">
        <span>🚪</span> Sair
      </button>
    </div>
  `;

  const ul = nav.querySelector<HTMLUListElement>('#sidebar-nav-list')!;

  for (const item of NAV_ITEMS) {
    if (item.adminOnly && user.perfil !== 'admin') continue;

    const li = document.createElement('li');
    li.className = 'sidebar-nav-item';

    const a = document.createElement('a');
    a.href = item.hash;
    a.dataset['hash'] = item.hash;
    a.className = 'sidebar-nav-link';
    a.innerHTML = `<span class="sidebar-nav-icon">${item.icon}</span>${item.label}`;

    li.appendChild(a);
    ul.appendChild(li);
  }

  nav.querySelector('#sidebar-logout-btn')!.addEventListener('click', () => auth.logout());

  sidebarEl = nav;
  return nav;
}

export function updateActiveLink(hash: string): void {
  const target = hash.startsWith('#/leads/') ? '#/leads' : hash;
  const container = sidebarEl ?? document.getElementById('sidebar');
  if (!container) return;

  container.querySelectorAll<HTMLAnchorElement>('.sidebar-nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset['hash'] === target);
  });
}
