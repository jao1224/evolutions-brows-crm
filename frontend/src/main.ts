// main.ts — Entry point: initializes layout and router
import * as auth from './auth.js';
import * as api from './api.js';
import { renderSidebar } from './components/sidebar.js';
import { initRouter, navigateNow } from './router.js';

export function renderPage(el: HTMLElement): void {
  const appContent = document.getElementById('app-content');
  if (!appContent) return;
  appContent.innerHTML = '';
  appContent.appendChild(el);
}

async function initSidebar(): Promise<void> {
  const sidebarContainer = document.getElementById('sidebar-container');
  if (!sidebarContainer) return;

  if (!auth.isAuthenticated()) {
    sidebarContainer.innerHTML = '';
    return;
  }

  try {
    const user = await api.getMe();
    auth.setSession(localStorage.getItem('crm_jwt') ?? '', user);
    const sidebarEl = renderSidebar(user);
    sidebarContainer.innerHTML = '';
    sidebarContainer.appendChild(sidebarEl);
  } catch {
    sidebarContainer.innerHTML = '';
  }
}

async function init(): Promise<void> {
  // Registra o listener de hashchange imediatamente
  initRouter();
  // Inicializa sidebar (pode ser async)
  await initSidebar();
  // Navega para a rota atual após tudo estar pronto
  navigateNow();
}

// Re-render sidebar after login (called by login page)
export async function refreshSidebar(): Promise<void> {
  await initSidebar();
}

init();
