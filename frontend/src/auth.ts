// auth.ts — JWT auth management
import type { UsuarioResponse } from './types.js';

export const TOKEN_KEY = 'crm_jwt';
export const USER_KEY = 'crm_user';

export function setSession(token: string, user: UsuarioResponse): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function isAuthenticated(): boolean {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1]));
    if (typeof payload.exp !== 'number') return false;
    return payload.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

export function getUser(): UsuarioResponse | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UsuarioResponse;
  } catch {
    return null;
  }
}

export function logout(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  const sidebar = document.getElementById('sidebar-container');
  if (sidebar) sidebar.innerHTML = '';
  window.location.hash = '#/login';
}

export function authHeaders(): HeadersInit {
  const token = localStorage.getItem(TOKEN_KEY);
  return {
    'Authorization': `Bearer ${token ?? ''}`,
    'Content-Type': 'application/json',
  };
}
