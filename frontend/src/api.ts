// api.ts — API fetch wrapper for CRM Admin Panel
import * as auth from './auth.js';
import type {
  TokenResponse,
  UsuarioResponse,
  UsuarioCreate,
  UsuarioUpdate,
  DashboardResponse,
  LeadResponse,
  LeadListResponse,
  LeadManualCreate,
  LeadUpdate,
  HistoricoLeadResponse,
  LeadQueryParams,
  ConfiguracaoResponse,
  ConfiguracaoUpdate,
  CustoResponse,
  CustoListResponse,
  CustoCreate,
  CustoUpdate,
  CustoResumoResponse,
  CustoQueryParams,
} from './types.js';

// Em produção (Docker/nginx), o proxy redireciona /api/ para o container api.
// Em desenvolvimento local, aponta direto para localhost:8000.
export const API_BASE = window.location.hostname === 'localhost' && window.location.port === '5173'
  ? 'http://localhost:8000'
  : '';

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    const response = await fetch(`${API_BASE}${path}`, options);
    if (response.status === 401) {
      auth.logout();
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    if (!response.ok) {
      let detail = `Erro ${response.status}`;
      try {
        const body = await response.json();
        if (body.detail) detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      } catch {
        // ignore parse error
      }
      throw new Error(detail);
    }
    if (response.status === 204) return undefined as unknown as T;
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão.');
    }
    throw err;
  }
}

// Auth
export async function login(email: string, senha: string): Promise<TokenResponse> {
  return apiFetch<TokenResponse>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, senha }),
  });
}

export async function getMe(): Promise<UsuarioResponse> {
  return apiFetch<UsuarioResponse>('/api/auth/me', {
    headers: auth.authHeaders(),
  });
}

// Dashboard
export async function getDashboard(): Promise<DashboardResponse> {
  return apiFetch<DashboardResponse>('/api/dashboard', {
    headers: auth.authHeaders(),
  });
}

// Leads
export async function getLeads(params: LeadQueryParams = {}): Promise<LeadListResponse> {
  const qs = buildQueryString(params as Record<string, unknown>);
  return apiFetch<LeadListResponse>(`/api/leads${qs}`, {
    headers: auth.authHeaders(),
  });
}

export async function getLead(id: number): Promise<LeadResponse> {
  return apiFetch<LeadResponse>(`/api/leads/${id}`, {
    headers: auth.authHeaders(),
  });
}

export async function createLeadManual(data: LeadManualCreate): Promise<LeadResponse> {
  return apiFetch<LeadResponse>('/api/leads/manual', {
    method: 'POST',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function updateLead(id: number, data: LeadUpdate): Promise<LeadResponse> {
  return apiFetch<LeadResponse>(`/api/leads/${id}`, {
    method: 'PATCH',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function getLeadHistorico(id: number): Promise<HistoricoLeadResponse[]> {
  return apiFetch<HistoricoLeadResponse[]>(`/api/leads/${id}/historico`, {
    headers: auth.authHeaders(),
  });
}

export async function notificarLead(id: number, mensagem: string): Promise<void> {
  return apiFetch<void>(`/api/leads/${id}/notificar`, {
    method: 'POST',
    headers: auth.authHeaders(),
    body: JSON.stringify({ mensagem }),
  });
}

export async function exportLeadsCSV(params: LeadQueryParams = {}): Promise<Blob> {
  const qs = buildQueryString(params as Record<string, unknown>);
  const response = await fetch(`${API_BASE}/api/leads/export${qs}`, {
    headers: auth.authHeaders(),
  });
  if (!response.ok) {
    throw new Error(`Erro ao exportar CSV: ${response.status}`);
  }
  return response.blob();
}

// Usuários
export async function getUsuarios(): Promise<UsuarioResponse[]> {
  return apiFetch<UsuarioResponse[]>('/api/usuarios', {
    headers: auth.authHeaders(),
  });
}

export async function createUsuario(data: UsuarioCreate): Promise<UsuarioResponse> {
  return apiFetch<UsuarioResponse>('/api/usuarios', {
    method: 'POST',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function updateUsuario(id: number, data: UsuarioUpdate): Promise<UsuarioResponse> {
  return apiFetch<UsuarioResponse>(`/api/usuarios/${id}`, {
    method: 'PATCH',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function deleteUsuario(id: number): Promise<void> {
  return apiFetch<void>(`/api/usuarios/${id}`, {
    method: 'DELETE',
    headers: auth.authHeaders(),
  });
}

// Configuração
export async function getConfiguracao(): Promise<ConfiguracaoResponse> {
  return apiFetch<ConfiguracaoResponse>('/api/configuracao', {
    headers: auth.authHeaders(),
  });
}

export async function updateConfiguracao(data: ConfiguracaoUpdate): Promise<ConfiguracaoResponse> {
  return apiFetch<ConfiguracaoResponse>('/api/configuracao', {
    method: 'PATCH',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

// Custos
export async function getCustos(params: CustoQueryParams = {}): Promise<CustoListResponse> {
  const qs = buildQueryString(params as Record<string, unknown>);
  return apiFetch<CustoListResponse>(`/api/custos${qs}`, {
    headers: auth.authHeaders(),
  });
}

export async function getCustosResumo(): Promise<CustoResumoResponse> {
  return apiFetch<CustoResumoResponse>('/api/custos/resumo', {
    headers: auth.authHeaders(),
  });
}

export async function createCusto(data: CustoCreate): Promise<CustoResponse> {
  return apiFetch<CustoResponse>('/api/custos', {
    method: 'POST',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function updateCusto(id: number, data: CustoUpdate): Promise<CustoResponse> {
  return apiFetch<CustoResponse>(`/api/custos/${id}`, {
    method: 'PATCH',
    headers: auth.authHeaders(),
    body: JSON.stringify(data),
  });
}

export async function deleteCusto(id: number): Promise<void> {
  return apiFetch<void>(`/api/custos/${id}`, {
    method: 'DELETE',
    headers: auth.authHeaders(),
  });
}

// Helpers
function buildQueryString(params: Record<string, unknown>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (entries.length === 0) return '';
  const qs = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
  return `?${qs}`;
}
