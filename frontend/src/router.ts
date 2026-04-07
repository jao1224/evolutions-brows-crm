// router.ts — Hash router with auth guard and profile guard
import * as auth from './auth.js';
import { updateActiveLink } from './components/sidebar.js';
import { renderLogin } from './pages/login.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderLeads } from './pages/leads.js';
import { renderLeadDetail } from './pages/lead-detail.js';
import { renderUsuarios } from './pages/usuarios.js';
import { renderConfiguracao } from './pages/configuracao.js';
import { renderCustos } from './pages/custos.js';

const PRIVATE_ROUTES = new Set([
  '#/dashboard',
  '#/leads',
  '#/usuarios',
  '#/configuracao',
  '#/custos',
]);

const ADMIN_ONLY_ROUTES = new Set(['#/usuarios', '#/configuracao']);

export function navigate(): void {
  const hash = window.location.hash || '#/dashboard';
  const appContent = document.getElementById('app-content');
  if (!appContent) return;

  // Auth guard
  if (PRIVATE_ROUTES.has(hash) || hash.startsWith('#/leads/')) {
    if (!auth.isAuthenticated()) {
      window.location.hash = '#/login';
      return;
    }
  }

  // Profile guard for admin-only routes
  if (ADMIN_ONLY_ROUTES.has(hash)) {
    const user = auth.getUser();
    if (!user || user.perfil !== 'admin') {
      window.location.hash = '#/dashboard';
      return;
    }
  }

  // Render page
  let pageEl: HTMLElement;

  if (hash === '#/login') {
    pageEl = renderLogin();
  } else if (hash === '#/dashboard') {
    pageEl = renderDashboard();
  } else if (hash === '#/leads') {
    pageEl = renderLeads();
  } else if (hash.startsWith('#/leads/')) {
    const id = parseInt(hash.replace('#/leads/', ''), 10);
    pageEl = renderLeadDetail(id);
  } else if (hash === '#/usuarios') {
    pageEl = renderUsuarios();
  } else if (hash === '#/configuracao') {
    pageEl = renderConfiguracao();
  } else if (hash === '#/custos') {
    pageEl = renderCustos();
  } else {
    // Default: redirect to dashboard or login
    window.location.hash = auth.isAuthenticated() ? '#/dashboard' : '#/login';
    return;
  }

  appContent.innerHTML = '';
  appContent.appendChild(pageEl);

  updateActiveLink(hash);
}

export function initRouter(): void {
  window.addEventListener('hashchange', () => navigate());
}

export function navigateNow(): void {
  navigate();
}
