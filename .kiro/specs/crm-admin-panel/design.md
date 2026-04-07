# Design Técnico — CRM Admin Panel

## Overview

O CRM Admin Panel é uma Single Page Application (SPA) construída com TypeScript puro, HTML e CSS nativos, sem nenhum framework de UI. A aplicação roda inteiramente no browser, compilada com `tsc`, e consome a API REST FastAPI existente via `fetch` nativo.

Decisões centrais de arquitetura:
- **Zero dependências de runtime**: apenas TypeScript como devDependency para compilação
- **Hash routing**: navegação via `window.location.hash` (`#/dashboard`, `#/leads`, etc.) — sem necessidade de servidor com suporte a history API
- **DOM imperativo**: páginas e componentes são funções que retornam `HTMLElement`, montados via `appendChild` no container principal
- **Auth guard centralizado**: o router verifica JWT no `localStorage` antes de renderizar qualquer rota privada
- **Compilação simples**: `tsc` com `outDir: dist`, sem bundler — cada arquivo `.ts` vira um `.js` em `dist/`

A API backend roda em `http://localhost:8000`. O painel é servido abrindo `index.html` diretamente ou via servidor estático simples.

---

## Architecture

### Estrutura de Pastas

```
frontend/
├── index.html              # Entry point HTML — carrega dist/main.js
├── tsconfig.json           # Configuração do compilador TypeScript
├── package.json            # Apenas typescript como devDependency
├── src/
│   ├── main.ts             # Entry point: inicializa router e renderiza layout
│   ├── router.ts           # Hash router — escuta hashchange e despacha rotas
│   ├── api.ts              # Funções fetch para cada endpoint da API
│   ├── auth.ts             # JWT no localStorage + auth guard
│   ├── types.ts            # Interfaces TypeScript (Lead, Usuario, etc.)
│   ├── components/
│   │   ├── sidebar.ts      # Barra lateral de navegação
│   │   ├── toast.ts        # Notificações toast
│   │   └── modal.ts        # Modal genérico para formulários
│   └── pages/
│       ├── login.ts
│       ├── dashboard.ts
│       ├── leads.ts
│       ├── lead-detail.ts
│       ├── usuarios.ts
│       ├── configuracao.ts
│       └── custos.ts
└── dist/                   # Output do tsc (gerado automaticamente)
```

### Fluxo de Inicialização

```mermaid
graph TD
    A[index.html carrega dist/main.js] --> B[main.ts: inicializa layout]
    B --> C[Monta sidebar + container principal]
    C --> D[router.ts: lê window.location.hash]
    D --> E{JWT no localStorage?}
    E -->|Não + rota privada| F[Redireciona para #/login]
    E -->|Sim ou rota pública| G[Renderiza página correspondente]
    G --> H[Página faz fetch à API]
    H --> I[Atualiza DOM com dados]
```

### Fluxo de Navegação (Hash Router)

```mermaid
graph LR
    LOGIN[#/login] -->|Login OK| DASH[#/dashboard]
    DASH --> LEADS[#/leads]
    LEADS --> DETAIL[#/leads/:id]
    DETAIL --> LEADS
    DASH --> USUARIOS[#/usuarios]
    DASH --> CONFIG[#/configuracao]
    DASH --> CUSTOS[#/custos]
    USUARIOS -->|perfil operacional| DASH
    CONFIG -->|perfil operacional| DASH
    QUALQUER_ROTA -->|JWT ausente/expirado| LOGIN
```

### Configuração do TypeScript (`tsconfig.json`)

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "moduleResolution": "node",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "noImplicitAny": true,
    "esModuleInterop": true,
    "lib": ["ES2020", "DOM"]
  },
  "include": ["src/**/*"]
}
```

### Como Servir o Frontend

```bash
# Opção 1 — npx serve (recomendado)
npx serve frontend/

# Opção 2 — Python
cd frontend && python -m http.server 3000

# Opção 3 — abrir diretamente no browser
# file:///caminho/para/frontend/index.html
# (funciona para hash routing, mas fetch à API pode ter restrições CORS)
```

### Compilação

```bash
cd frontend
npm install          # instala typescript
npx tsc              # compila src/ → dist/
npx tsc --watch      # modo watch durante desenvolvimento
```

---

## Components and Interfaces

### Hash Router (`router.ts`)

O router escuta o evento `hashchange` e o evento `load` inicial. Para cada mudança de hash, executa o auth guard e despacha para a função de página correspondente.

```typescript
// Funcionamento central do router
window.addEventListener('hashchange', () => router.navigate());
window.addEventListener('load', () => router.navigate());

// Mapeamento de rotas
const routes: Record<string, () => HTMLElement> = {
  '#/login':        renderLogin,
  '#/dashboard':    renderDashboard,
  '#/leads':        renderLeads,
  '#/leads/:id':    renderLeadDetail,   // match por prefixo
  '#/usuarios':     renderUsuarios,
  '#/configuracao': renderConfiguracao,
  '#/custos':       renderCustos,
};
```

**Auth Guard**: antes de renderizar qualquer rota privada, o router chama `auth.isAuthenticated()`. Se retornar `false`, redireciona para `#/login` via `window.location.hash = '#/login'`.

**Guard de perfil**: rotas `#/usuarios` e `#/configuracao` verificam adicionalmente `auth.getUser()?.perfil === 'admin'`. Se não for admin, redireciona para `#/dashboard`.

**Highlight do menu ativo**: após cada navegação, o router atualiza a classe CSS `active` no item de sidebar correspondente ao hash atual.

### Auth Module (`auth.ts`)

```typescript
const TOKEN_KEY = 'crm_jwt';
const USER_KEY  = 'crm_user';

// Armazena token e dados do usuário após login
function setSession(token: string, user: UsuarioResponse): void

// Verifica se há JWT válido (não expirado) no localStorage
function isAuthenticated(): boolean

// Retorna dados do usuário autenticado
function getUser(): UsuarioResponse | null

// Remove sessão e redireciona para login
function logout(): void

// Retorna headers com Authorization para uso no fetch
function authHeaders(): HeadersInit
```

A verificação de expiração é feita decodificando o payload JWT (base64) e comparando `exp` com `Date.now() / 1000`. Não há chamada à API nessa verificação — é puramente local.

### API Module (`api.ts`)

Todas as funções usam `fetch` nativo. Erros HTTP são tratados centralmente: se a resposta for 401, chama `auth.logout()` automaticamente. Para outros erros 4xx/5xx, lança um `Error` com a mensagem retornada pela API.

```typescript
// Wrapper central
async function apiFetch<T>(path: string, options?: RequestInit): Promise<T>

// Auth
async function login(email: string, senha: string): Promise<TokenResponse>
async function getMe(): Promise<UsuarioResponse>

// Dashboard
async function getDashboard(): Promise<DashboardResponse>

// Leads
async function getLeads(params: LeadQueryParams): Promise<LeadListResponse>
async function getLead(id: number): Promise<LeadResponse>
async function createLeadManual(data: LeadManualCreate): Promise<LeadResponse>
async function updateLead(id: number, data: LeadUpdate): Promise<LeadResponse>
async function getLeadHistorico(id: number): Promise<HistoricoLeadResponse[]>
async function notificarLead(id: number, mensagem: string): Promise<void>
async function exportLeadsCSV(params: LeadQueryParams): Promise<Blob>

// Usuários
async function getUsuarios(): Promise<UsuarioResponse[]>
async function createUsuario(data: UsuarioCreate): Promise<UsuarioResponse>
async function updateUsuario(id: number, data: UsuarioUpdate): Promise<UsuarioResponse>
async function deleteUsuario(id: number): Promise<void>

// Configuração
async function getConfiguracao(): Promise<ConfiguracaoResponse>
async function updateConfiguracao(data: ConfiguracaoUpdate): Promise<ConfiguracaoResponse>

// Custos
async function getCustos(params: CustoQueryParams): Promise<CustoListResponse>
async function getCustosResumo(): Promise<CustoResumoResponse>
async function createCusto(data: CustoCreate): Promise<CustoResponse>
async function updateCusto(id: number, data: CustoUpdate): Promise<CustoResponse>
async function deleteCusto(id: number): Promise<void>
```

### Componentes (`components/`)

**`sidebar.ts`**: retorna um `<nav>` com links hash. Recebe o perfil do usuário para ocultar itens admin. Expõe `updateActiveLink(hash: string)` para o router atualizar o item ativo.

**`toast.ts`**: exibe notificações flutuantes. `showToast(message, type: 'success'|'error'|'info')` cria um elemento, o insere no DOM e o remove após 3 segundos.

**`modal.ts`**: modal genérico. `openModal(title, contentEl)` exibe o modal; `closeModal()` o fecha. Usado por formulários de criação/edição.

### Renderização de Páginas

Cada página é uma função `render*(): HTMLElement` que:
1. Cria o container principal com `document.createElement`
2. Define o HTML inicial (com loading state) via `innerHTML`
3. Dispara o(s) `fetch` necessários
4. Atualiza o DOM com os dados recebidos
5. Registra event listeners para interações

O `main.ts` monta o resultado no `<div id="app-content">` via:
```typescript
appContent.innerHTML = '';
appContent.appendChild(renderDashboard());
```

---

## Data Models

### Interfaces TypeScript (`types.ts`)

```typescript
// Enums
type StatusLead =
  | 'lead_captado' | 'lead_aquecido' | 'lead_morno'
  | 'aguardando_pagamento' | 'pagamento_realizado'
  | 'nao_convertido' | 'lead_frio';

type OrigemLead = 'landing_page' | 'manual' | 'stone';
type PerfilUsuario = 'admin' | 'operacional';

// Lead
interface LeadResponse {
  id: number;
  nome: string;
  whatsapp: string;
  email?: string;
  cidade?: string;
  estado?: string;
  origem: OrigemLead;
  status: StatusLead;
  valor_pago?: number;
  data_entrada: string;       // ISO 8601
  data_pagamento?: string;
  id_transacao_stone?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  criado_por?: number;
  atualizado_em?: string;
}

interface LeadListResponse {
  items: LeadResponse[];
  total: number;
  page: number;
  page_size: number;
}

interface LeadManualCreate {
  nome: string;
  whatsapp: string;
  email?: string;
  cidade?: string;
  estado?: string;
  status?: StatusLead;
}

interface LeadUpdate {
  nome?: string;
  status?: StatusLead;
  email?: string;
  cidade?: string;
  estado?: string;
  valor_pago?: number;
  observacoes?: string;
}

interface HistoricoLeadResponse {
  id: number;
  lead_id: number;
  status_anterior?: string;
  status_novo?: string;
  alterado_por?: number;
  alterado_por_label?: string;
  data_alteracao: string;
}

// Usuário
interface UsuarioResponse {
  id: number;
  nome?: string;
  email: string;
  perfil: PerfilUsuario;
  ativo: boolean;
  criado_em: string;
}

interface UsuarioCreate {
  nome: string;
  email: string;
  senha: string;
  perfil: PerfilUsuario;
}

interface UsuarioUpdate {
  nome?: string;
  email?: string;
  perfil?: PerfilUsuario;
  ativo?: boolean;
}

// Configuração
interface ConfiguracaoResponse {
  id: number;
  nome_evento?: string;
  data_evento?: string;
  capacidade_maxima?: number;
  valor_ingresso?: number;
  atualizado_em?: string;
  vagas_disponiveis: number;
}

interface ConfiguracaoUpdate {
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
interface CustoResponse {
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

interface CustoListResponse {
  items: CustoResponse[];
  total: number;
  page: number;
  page_size: number;
}

interface CustoCreate {
  descricao: string;
  categoria: string;
  valor: number;
  data_custo: string;
  comprovante_url?: string;
  observacoes?: string;
}

interface CustoUpdate {
  descricao?: string;
  categoria?: string;
  valor?: number;
  data_custo?: string;
  comprovante_url?: string;
  observacoes?: string;
}

interface CustoResumoResponse {
  por_categoria: Record<string, number>;
  total_geral: number;
}

// Dashboard
interface EvolucaoDiaria {
  data: string;
  total: number;
}

interface DashboardResponse {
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
}

// Auth
interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

// Query params
interface LeadQueryParams {
  page?: number;
  page_size?: number;
  status?: StatusLead;
  origem?: OrigemLead;
  cidade?: string;
  data_inicio?: string;
  data_fim?: string;
}

interface CustoQueryParams {
  page?: number;
  page_size?: number;
  categoria?: string;
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Login armazena JWT e redireciona

*For any* combinação de email e senha que resulte em resposta HTTP 200 da API, após a submissão do formulário de login o `localStorage` deve conter o JWT retornado e o hash da página deve ser `#/dashboard`.

**Validates: Requirements 1.2**

---

### Property 2: Auth guard redireciona rotas privadas sem JWT

*For any* rota privada (`#/dashboard`, `#/leads`, `#/leads/:id`, `#/usuarios`, `#/configuracao`, `#/custos`) acessada quando o `localStorage` não contém um JWT válido, o router deve redirecionar para `#/login` sem renderizar o conteúdo da página.

**Validates: Requirements 1.4**

---

### Property 3: Logout limpa sessão

*For any* usuário autenticado que clica em "Sair", o JWT deve ser removido do `localStorage` e o hash deve ser `#/login`.

**Validates: Requirements 1.5**

---

### Property 4: Todas as requisições autenticadas incluem Authorization header

*For any* chamada à API feita enquanto há JWT no `localStorage`, o header `Authorization: Bearer <token>` deve estar presente na requisição e o valor do token deve ser idêntico ao armazenado no `localStorage`.

**Validates: Requirements 1.6**

---

### Property 5: Filtros ativos são incluídos na URL de fetch

*For any* combinação de filtros ativos (`status`, `origem`, `cidade`, `data_inicio`, `data_fim`, `page`, `page_size`), a URL da requisição `GET /api/leads` deve conter exatamente os parâmetros de query correspondentes aos filtros informados, sem parâmetros extras ou ausentes.

**Validates: Requirements 3.2, 3.3, 3.4, 3.5, 3.6**

---

### Property 6: Formatação de valores monetários e percentuais

*For any* número representando valor monetário, a função de formatação deve retornar uma string iniciando com `R$` seguida do valor com duas casas decimais. *For any* número representando percentual, a função deve retornar uma string com uma casa decimal seguida de `%`.

**Validates: Requirements 2.5**

---

### Property 7: Validação de campos obrigatórios impede fetch

*For any* submissão de formulário (lead manual ou custo) com campos obrigatórios vazios ou compostos apenas de espaços em branco, nenhuma requisição `fetch` deve ser disparada e mensagens de validação devem estar visíveis no DOM.

**Validates: Requirements 4.4, 8.7**

---

### Property 8: Criação de lead manual atualiza listagem

*For any* payload válido de lead manual submetido com sucesso (HTTP 201), a listagem de leads deve ser re-buscada da API e o novo lead deve aparecer na tabela.

**Validates: Requirements 4.2**

---

### Property 9: Clique em lead navega para rota de detalhe

*For any* lead exibido na tabela, clicar na linha deve atualizar `window.location.hash` para `#/leads/{id}` onde `{id}` corresponde ao `id` do lead clicado.

**Validates: Requirements 5.1**

---

### Property 10: Histórico de lead exibido em ordem cronológica crescente

*For any* lead com histórico retornado pela API, os registros exibidos na tela de detalhe devem estar ordenados por `data_alteracao` de forma crescente (mais antigo primeiro).

**Validates: Requirements 5.2**

---

### Property 11: Rotas admin-only redirecionam usuários operacionais

*For any* usuário com perfil `operacional`, tentar acessar `#/usuarios` ou `#/configuracao` deve redirecionar para `#/dashboard`, e os itens "Usuários" e "Configuração" não devem estar visíveis na sidebar.

**Validates: Requirements 6.6, 7.4**

---

### Property 12: Sidebar presente e item ativo destacado em rotas privadas

*For any* rota privada renderizada, a sidebar deve estar presente no DOM e o item de menu correspondente ao hash atual deve ter a classe CSS `active`, enquanto os demais itens não devem ter essa classe.

**Validates: Requirements 9.1, 9.2**

---

### Property 13: Dados do usuário autenticado exibidos na sidebar

*For any* usuário autenticado, a sidebar deve exibir o nome e o perfil do usuário obtidos via `GET /api/auth/me` após o login.

**Validates: Requirements 9.3**

---

### Property 14: Toast de sucesso exibido após operações bem-sucedidas

*For any* operação de criação ou edição concluída com sucesso (HTTP 200 ou 201), um elemento toast com classe `success` deve ser inserido no DOM e permanecer visível por pelo menos 3 segundos antes de ser removido.

**Validates: Requirements 10.1**

---

### Property 15: Toast de erro exibido para respostas HTTP 4xx/5xx

*For any* resposta da API com status HTTP 4xx ou 5xx (exceto 401, que é tratado pelo auth guard), um elemento toast com classe `error` deve ser inserido no DOM com uma mensagem descritiva do erro.

**Validates: Requirements 10.2**

---

### Property 16: Botão de submissão desabilitado durante fetch em andamento

*For any* formulário com uma requisição `fetch` em andamento, o botão de submissão deve ter o atributo `disabled` definido, sendo reabilitado após a conclusão da requisição (sucesso ou erro).

**Validates: Requirements 10.4**

---

## Error Handling

### Estratégia Central no `api.ts`

O wrapper `apiFetch` centraliza todo o tratamento de erros HTTP:

| Situação | Comportamento |
|---|---|
| HTTP 401 | Chama `auth.logout()` → redireciona para `#/login` |
| HTTP 409 (WhatsApp duplicado) | Lança `Error` com mensagem da API → toast de erro |
| HTTP 404 (lead não encontrado) | Lança `Error` → página exibe mensagem inline |
| HTTP 502 (falha WhatsApp) | Lança `Error` → toast "Falha ao enviar mensagem. Tente novamente." |
| HTTP 4xx/5xx genérico | Lança `Error` com `detail` da resposta JSON → toast de erro |
| Erro de rede (fetch rejeita) | Captura `TypeError` → toast "Não foi possível conectar ao servidor. Verifique sua conexão." |

### Tratamento de Erros por Página

```typescript
// Padrão usado em todas as páginas
async function loadData(): Promise<void> {
  setLoading(true);
  try {
    const data = await api.getDashboard();
    renderCards(data);
  } catch (err) {
    // api.ts já tratou 401 (logout automático)
    // Para outros erros, exibe toast
    showToast(err instanceof Error ? err.message : 'Erro desconhecido', 'error');
  } finally {
    setLoading(false);
  }
}
```

### Validação de Formulários (Client-side)

Validação ocorre antes do `fetch`, sem chamada à API:
- Campos obrigatórios: verifica `value.trim() !== ''`
- WhatsApp: verifica formato numérico mínimo
- Valor monetário: verifica `parseFloat(value) > 0`

Erros de validação são exibidos como `<span class="field-error">` abaixo do campo correspondente.

---

## Testing Strategy

### Abordagem Dual

O projeto utiliza dois tipos complementares de teste:

- **Testes unitários/de integração**: verificam exemplos concretos, casos de borda e comportamentos específicos de UI
- **Testes baseados em propriedades (PBT)**: verificam invariantes universais com entradas geradas aleatoriamente

### Stack de Testes

| Ferramenta | Propósito |
|---|---|
| `vitest` | Runner principal (suporta TypeScript nativo, sem bundler complexo) |
| `@vitest/browser` ou `jsdom` | Ambiente DOM para testes de componentes |
| `fast-check` | Property-based testing (PBT) para TypeScript |
| `msw` (Mock Service Worker) | Mock de requisições `fetch` nos testes |

### Configuração

```bash
# package.json (devDependencies adicionais para testes)
{
  "devDependencies": {
    "typescript": "^5.0.0",
    "vitest": "^1.0.0",
    "jsdom": "^24.0.0",
    "fast-check": "^3.0.0",
    "msw": "^2.0.0"
  },
  "scripts": {
    "build": "tsc",
    "test": "vitest --run"
  }
}
```

### Testes Unitários — Exemplos e Casos de Borda

```typescript
// tests/auth.test.ts
describe('auth module', () => {
  it('isAuthenticated retorna false quando localStorage está vazio', () => {
    localStorage.clear();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('authHeaders inclui Bearer token quando autenticado', () => {
    auth.setSession('token123', mockUser);
    const headers = auth.authHeaders() as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer token123');
  });

  it('logout remove JWT do localStorage', () => {
    auth.setSession('token123', mockUser);
    auth.logout();
    expect(localStorage.getItem('crm_jwt')).toBeNull();
  });
});

// tests/formatting.test.ts
describe('formatCurrency', () => {
  it('formata zero como R$ 0,00', () => {
    expect(formatCurrency(0)).toBe('R$ 0,00');
  });

  it('formata valor negativo corretamente', () => {
    expect(formatCurrency(-150.5)).toMatch(/^R\$/);
  });
});

// tests/router.test.ts
describe('router auth guard', () => {
  it('redireciona para #/login quando JWT ausente em rota privada', () => {
    localStorage.clear();
    router.navigate('#/dashboard');
    expect(window.location.hash).toBe('#/login');
  });

  it('redireciona operacional para #/dashboard ao acessar #/usuarios', () => {
    auth.setSession('token', { ...mockUser, perfil: 'operacional' });
    router.navigate('#/usuarios');
    expect(window.location.hash).toBe('#/dashboard');
  });
});
```

### Testes Baseados em Propriedades (fast-check)

Cada teste de propriedade deve rodar no mínimo 100 iterações. Cada teste referencia a propriedade do design com o formato:

`// Feature: crm-admin-panel, Property N: <texto da propriedade>`

```typescript
// tests/properties.test.ts
import * as fc from 'fast-check';

// Feature: crm-admin-panel, Property 6: Formatação de valores monetários e percentuais
test('formatCurrency sempre retorna string iniciando com R$', () => {
  fc.assert(
    fc.property(fc.float({ min: 0, max: 1_000_000 }), (value) => {
      const result = formatCurrency(value);
      return result.startsWith('R$');
    }),
    { numRuns: 100 }
  );
});

test('formatPercent sempre retorna string terminando com %', () => {
  fc.assert(
    fc.property(fc.float({ min: 0, max: 100 }), (value) => {
      const result = formatPercent(value);
      return result.endsWith('%');
    }),
    { numRuns: 100 }
  );
});

// Feature: crm-admin-panel, Property 7: Validação de campos obrigatórios impede fetch
test('formulário de lead manual não dispara fetch com campos obrigatórios vazios', () => {
  fc.assert(
    fc.property(
      fc.string().filter(s => s.trim() === ''), // strings de espaços em branco
      (emptyValue) => {
        const fetchSpy = vi.spyOn(global, 'fetch');
        submitLeadForm({ nome: emptyValue, whatsapp: '11999990001' });
        expect(fetchSpy).not.toHaveBeenCalled();
        fetchSpy.mockRestore();
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: crm-admin-panel, Property 5: Filtros ativos são incluídos na URL de fetch
test('filtro de status é incluído na URL de fetch', () => {
  fc.assert(
    fc.property(
      fc.constantFrom('lead_captado', 'lead_aquecido', 'pagamento_realizado', 'nao_convertido'),
      (status) => {
        const url = buildLeadsUrl({ status });
        return url.includes(`status=${status}`);
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: crm-admin-panel, Property 10: Histórico em ordem cronológica crescente
test('histórico de lead é sempre exibido em ordem cronológica crescente', () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({ data_alteracao: fc.date().map(d => d.toISOString()) }),
        { minLength: 1, maxLength: 20 }
      ),
      (historico) => {
        const sorted = sortHistorico(historico);
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i].data_alteracao < sorted[i - 1].data_alteracao) return false;
        }
        return true;
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: crm-admin-panel, Property 4: Todas as requisições autenticadas incluem Authorization header
test('apiFetch sempre inclui Authorization header quando JWT presente', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 10, maxLength: 200 }), // tokens JWT simulados
      async (token) => {
        auth.setSession(token, mockUser);
        const capturedHeaders: HeadersInit[] = [];
        vi.spyOn(global, 'fetch').mockImplementation(async (_, opts) => {
          capturedHeaders.push(opts?.headers ?? {});
          return new Response('{}', { status: 200 });
        });
        await api.getDashboard();
        const authHeader = (capturedHeaders[0] as Record<string, string>)['Authorization'];
        return authHeader === `Bearer ${token}`;
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: crm-admin-panel, Property 12: Sidebar presente e item ativo destacado
test('item de menu ativo corresponde ao hash atual', () => {
  fc.assert(
    fc.property(
      fc.constantFrom('#/dashboard', '#/leads', '#/custos'),
      (hash) => {
        window.location.hash = hash;
        const sidebar = renderSidebar(mockAdminUser);
        document.body.appendChild(sidebar);
        updateActiveLink(hash);
        const activeItems = sidebar.querySelectorAll('.active');
        return activeItems.length === 1;
      }
    ),
    { numRuns: 100 }
  );
});

// Feature: crm-admin-panel, Property 16: Botão desabilitado durante fetch
test('botão de submissão fica disabled durante fetch em andamento', () => {
  fc.assert(
    fc.property(fc.boolean(), (_) => {
      const form = renderLeadForm();
      const btn = form.querySelector('button[type="submit"]') as HTMLButtonElement;
      setFormLoading(form, true);
      return btn.disabled === true;
    }),
    { numRuns: 100 }
  );
});
```

### Cobertura Esperada

| Módulo | Tipo de Teste | Foco |
|---|---|---|
| `auth.ts` | Unitário + Propriedade | Sessão, headers, expiração JWT |
| `router.ts` | Unitário | Auth guard, guard de perfil, highlight ativo |
| `api.ts` | Unitário + Propriedade | Headers, tratamento de erros, URLs de fetch |
| `components/toast.ts` | Unitário | Aparência, duração, remoção do DOM |
| `components/sidebar.ts` | Propriedade | Item ativo, visibilidade por perfil |
| Formatação | Propriedade | Moeda, percentual, datas |
| Validação de formulários | Propriedade | Campos obrigatórios, whitespace |
| Ordenação de histórico | Propriedade | Ordem cronológica crescente |
