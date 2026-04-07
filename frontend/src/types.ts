// types.ts — TypeScript interfaces for CRM Admin Panel

// Enums
export type StatusLead =
  | 'lead_captado'
  | 'lead_aquecido'
  | 'lead_morno'
  | 'aguardando_pagamento'
  | 'pagamento_realizado'
  | 'nao_convertido'
  | 'lead_frio';

export type OrigemLead = 'landing_page' | 'manual' | 'stone';
export type PerfilUsuario = 'admin' | 'operacional';

// Lead
export interface LeadResponse {
  id: number;
  nome: string;
  whatsapp: string;
  email?: string;
  cidade?: string;
  estado?: string;
  origem: OrigemLead;
  status: StatusLead;
  valor_pago?: number;
  data_entrada: string;
  data_pagamento?: string;
  id_transacao_stone?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  criado_por?: number;
  atualizado_em?: string;
}

export interface LeadListResponse {
  items: LeadResponse[];
  total: number;
  page: number;
  page_size: number;
}

export interface LeadManualCreate {
  nome: string;
  whatsapp: string;
  email?: string;
  cidade?: string;
  estado?: string;
  status?: StatusLead;
}

export interface LeadUpdate {
  nome?: string;
  status?: StatusLead;
  email?: string;
  cidade?: string;
  estado?: string;
  valor_pago?: number;
  observacoes?: string;
}

export interface HistoricoLeadResponse {
  id: number;
  lead_id: number;
  status_anterior?: string;
  status_novo?: string;
  alterado_por?: number;
  alterado_por_label?: string;
  data_alteracao: string;
}

export interface LeadQueryParams {
  page?: number;
  page_size?: number;
  status?: StatusLead;
  origem?: OrigemLead;
  cidade?: string;
  nome?: string;
  data_inicio?: string;
  data_fim?: string;
}

// Usuário
export interface UsuarioResponse {
  id: number;
  nome?: string;
  email: string;
  perfil: PerfilUsuario;
  ativo: boolean;
  criado_em: string;
}

export interface UsuarioCreate {
  nome: string;
  email: string;
  senha: string;
  perfil: PerfilUsuario;
}

export interface UsuarioUpdate {
  nome?: string;
  email?: string;
  perfil?: PerfilUsuario;
  ativo?: boolean;
}

// Configuração
export interface ConfiguracaoResponse {
  id: number;
  nome_evento?: string;
  data_evento?: string;
  capacidade_maxima?: number;
  valor_ingresso?: number;
  allowed_origins?: string;
  whatsapp_api_url?: string;
  atualizado_em?: string;
  vagas_disponiveis: number;
}

export interface ConfiguracaoUpdate {
  nome_evento?: string;
  data_evento?: string;
  capacidade_maxima?: number;
  valor_ingresso?: number;
  stone_hmac_secret?: string;
  allowed_origins?: string;
  whatsapp_api_url?: string;
  whatsapp_token?: string;
}

// Custo
export interface CustoResponse {
  id: number;
  descricao: string;
  categoria: string;
  valor: number;
  data_custo: string;
  comprovante_url?: string;
  observacoes?: string;
  criado_por?: number;
  criado_em: string;
}

export interface CustoListResponse {
  items: CustoResponse[];
  total: number;
  page: number;
  page_size: number;
}

export interface CustoCreate {
  descricao: string;
  categoria: string;
  valor: number;
  data_custo: string;
  comprovante_url?: string;
  observacoes?: string;
}

export interface CustoUpdate {
  descricao?: string;
  categoria?: string;
  valor?: number;
  data_custo?: string;
  comprovante_url?: string;
  observacoes?: string;
}

export interface CustoResumoResponse {
  por_categoria: Record<string, number>;
  total_geral: number;
}

export interface CustoQueryParams {
  page?: number;
  page_size?: number;
  categoria?: string;
}

// Dashboard
export interface EvolucaoDiaria {
  data: string;
  total: number;
}

export interface DashboardResponse {
  total_leads: number;
  leads_por_status: Record<string, number>;
  leads_por_origem: Record<string, number>;
  receita_acumulada: number;
  receita_potencial: number;
  total_pagamentos_pendentes: number;
  ticket_medio: number;
  taxa_conversao: number;
  percentual_ocupacao: number;
  evolucao_diaria: EvolucaoDiaria[];
  tempo_medio_conversao_dias?: number;
  total_custos: number;
  resultado_financeiro: number;
}

// Auth
export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}
