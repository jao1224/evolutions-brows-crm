# Plano de Implementação: CRM Admin Panel

## Visão Geral

SPA TypeScript puro compilada com `tsc`, sem bundlers ou frameworks de UI. Consome a API FastAPI via `fetch` nativo com hash routing. Implementação incremental em 8 fases, cada uma entregando funcionalidade verificável.

## Tarefas

- [ ] 1. Fundação — Estrutura do projeto, módulos base e componentes compartilhados
  - [x] 1.1 Criar estrutura de pastas e arquivos de configuração
    - Criar `frontend/package.json` com `typescript`, `vitest`, `jsdom`, `fast-check` e `msw` como devDependencies e scripts `build` e `test`
    - Criar `frontend/tsconfig.json` com `target: ES2020`, `module: ES2020`, `strict: true`, `outDir: ./dist`, `rootDir: ./src`, `lib: ["ES2020", "DOM"]`
    - Criar `frontend/index.html` com `<div id="app">`, `<div id="sidebar-container">`, `<div id="app-content">` e `<script type="module" src="dist/main.js">`
    - Criar esqueletos vazios de todos os arquivos `src/`: `main.ts`, `router.ts`, `api.ts`, `auth.ts`, `types.ts`, `components/sidebar.ts`, `components/toast.ts`, `components/modal.ts`, `pages/login.ts`, `pages/dashboard.ts`, `pages/leads.ts`, `pages/lead-detail.ts`, `pages/usuarios.ts`, `pages/configuracao.ts`, `pages/custos.ts`
    - _Requirements: 9.1_

  - [x] 1.2 Implementar `types.ts` com todas as interfaces TypeScript
    - Definir tipos: `StatusLead`, `OrigemLead`, `PerfilUsuario`
    - Definir interfaces: `LeadResponse`, `LeadListResponse`, `LeadManualCreate`, `LeadUpdate`, `HistoricoLeadResponse`
    - Definir interfaces: `UsuarioResponse`, `UsuarioCreate`, `UsuarioUpdate`
    - Definir interfaces: `ConfiguracaoResponse`, `ConfiguracaoUpdate`
    - Definir interfaces: `CustoResponse`, `CustoListResponse`, `CustoCreate`, `CustoUpdate`, `CustoResumoResponse`
    - Definir interfaces: `DashboardResponse`, `EvolucaoDiaria`, `TokenResponse`, `LeadQueryParams`, `CustoQueryParams`
    - _Requirements: todos os módulos_

  - [x] 1.3 Implementar `auth.ts`
    - Implementar `setSession(token, user)`, `isAuthenticated()`, `getUser()`, `logout()`, `authHeaders()`
    - `isAuthenticated()` deve decodificar o payload JWT (base64) e comparar `exp` com `Date.now() / 1000`
    - `logout()` remove `crm_jwt` e `crm_user` do `localStorage` e redireciona para `#/login`
    - `authHeaders()` retorna `{ Authorization: 'Bearer <token>' }` quando autenticado
    - _Requirements: 1.4, 1.5, 1.6, 1.7_

  - [ ]* 1.4 Escrever testes unitários para `auth.ts`
    - Testar `isAuthenticated()` com localStorage vazio → `false`
    - Testar `authHeaders()` inclui `Bearer token` quando autenticado
    - Testar `logout()` remove JWT do localStorage
    - _Requirements: 1.4, 1.5, 1.6_

  - [ ]* 1.5 Escrever testes de propriedade para `auth.ts`
    - **Property 3: Logout limpa sessão**
    - **Validates: Requirements 1.5**
    - **Property 4: Todas as requisições autenticadas incluem Authorization header**
    - **Validates: Requirements 1.6**

  - [x] 1.6 Implementar `api.ts` com wrapper `apiFetch` e todas as funções de endpoint
    - Implementar `apiFetch<T>(path, options?)`: trata 401 chamando `auth.logout()`, lança `Error` para outros 4xx/5xx com `detail` da resposta, captura `TypeError` de rede com mensagem "Não foi possível conectar ao servidor. Verifique sua conexão."
    - Implementar funções de auth: `login`, `getMe`
    - Implementar funções de dashboard: `getDashboard`
    - Implementar funções de leads: `getLeads`, `getLead`, `createLeadManual`, `updateLead`, `getLeadHistorico`, `notificarLead`, `exportLeadsCSV`
    - Implementar funções de usuários: `getUsuarios`, `createUsuario`, `updateUsuario`, `deleteUsuario`
    - Implementar funções de configuração: `getConfiguracao`, `updateConfiguracao`
    - Implementar funções de custos: `getCustos`, `getCustosResumo`, `createCusto`, `updateCusto`, `deleteCusto`
    - _Requirements: 1.6, 1.7, 10.2, 10.3_

  - [ ]* 1.7 Escrever testes de propriedade para `api.ts`
    - **Property 4: Todas as requisições autenticadas incluem Authorization header**
    - **Validates: Requirements 1.6**

  - [x] 1.8 Implementar `router.ts` com hash router, auth guard e guard de perfil
    - Escutar `hashchange` e `load`; mapear hashes para funções `render*`
    - Auth guard: verificar `auth.isAuthenticated()` antes de renderizar rota privada; redirecionar para `#/login` se falso
    - Guard de perfil: verificar `auth.getUser()?.perfil === 'admin'` para `#/usuarios` e `#/configuracao`; redirecionar para `#/dashboard` se operacional
    - Após cada navegação, chamar `sidebar.updateActiveLink(hash)`
    - Suportar match por prefixo para `#/leads/:id`
    - _Requirements: 1.4, 6.6, 7.4, 9.2_

  - [ ]* 1.9 Escrever testes unitários para `router.ts`
    - Testar redirecionamento para `#/login` quando JWT ausente em rota privada
    - Testar redirecionamento de operacional para `#/dashboard` ao acessar `#/usuarios`
    - _Requirements: 1.4, 6.6, 7.4_

  - [ ]* 1.10 Escrever testes de propriedade para `router.ts`
    - **Property 2: Auth guard redireciona rotas privadas sem JWT**
    - **Validates: Requirements 1.4**
    - **Property 11: Rotas admin-only redirecionam usuários operacionais**
    - **Validates: Requirements 6.6, 7.4**

  - [x] 1.11 Implementar `components/sidebar.ts`
    - Retornar `<nav>` com links hash para Dashboard, Leads, Usuários (apenas admin), Configuração (apenas admin) e Custos
    - Receber perfil do usuário para ocultar itens admin quando `perfil === 'operacional'`
    - Expor `updateActiveLink(hash)` que adiciona classe `active` ao item correspondente e remove dos demais
    - Exibir nome e perfil do usuário autenticado
    - Incluir botão "Sair" que chama `auth.logout()`
    - _Requirements: 9.1, 9.2, 9.3_

  - [ ]* 1.12 Escrever testes de propriedade para `sidebar.ts`
    - **Property 12: Sidebar presente e item ativo destacado em rotas privadas**
    - **Validates: Requirements 9.1, 9.2**
    - **Property 11: Itens admin ocultos para perfil operacional**
    - **Validates: Requirements 6.6, 7.4**

  - [x] 1.13 Implementar `components/toast.ts`
    - `showToast(message, type: 'success'|'error'|'info')`: cria elemento com classe correspondente, insere no DOM e remove após 3 segundos
    - _Requirements: 10.1, 10.2_

  - [ ]* 1.14 Escrever testes unitários para `components/toast.ts`
    - Testar que toast é inserido no DOM com classe correta
    - Testar que toast é removido após 3 segundos
    - _Requirements: 10.1, 10.2_

  - [ ]* 1.15 Escrever testes de propriedade para `components/toast.ts`
    - **Property 14: Toast de sucesso exibido após operações bem-sucedidas**
    - **Validates: Requirements 10.1**
    - **Property 15: Toast de erro exibido para respostas HTTP 4xx/5xx**
    - **Validates: Requirements 10.2**

  - [x] 1.16 Implementar `components/modal.ts`
    - `openModal(title, contentEl)`: exibe modal com título e conteúdo fornecido
    - `closeModal()`: fecha e remove o modal do DOM
    - _Requirements: 4.1, 6.2, 8.3_

  - [x] 1.17 Implementar CSS responsivo em `frontend/styles.css`
    - Variáveis CSS para cores, espaçamentos e tipografia
    - Layout base: sidebar fixa à esquerda + área de conteúdo principal
    - Estilos para: tabelas, formulários, cards, botões, toast, modal, loading spinner
    - Media query para largura mínima de 768px: sidebar colapsável ou menu hamburguer
    - Importar `styles.css` no `index.html`
    - _Requirements: 9.5_

  - [x] 1.18 Implementar `main.ts` e conectar todos os módulos
    - Inicializar layout: montar sidebar no `#sidebar-container` com dados do usuário autenticado
    - Inicializar router e disparar navegação inicial
    - Exportar função `renderPage(el)` que limpa `#app-content` e monta o elemento recebido
    - _Requirements: 9.1, 9.3_

- [ ] 2. Checkpoint — Fundação
  - Verificar que `npx tsc` compila sem erros
  - Verificar que `npm test` executa os testes da fundação sem falhas
  - Garantir que `index.html` abre no browser e o router redireciona para `#/login`

- [ ] 3. Login — Página de autenticação funcional
  - [x] 3.1 Implementar `pages/login.ts`
    - Renderizar formulário com campos `email` e `senha` e botão "Entrar"
    - Ao submeter: desabilitar botão, chamar `api.login(email, senha)`, chamar `auth.setSession(token, user)` e redirecionar para `#/dashboard`
    - Se API retornar 401: exibir mensagem inline "Credenciais inválidas" sem redirecionar
    - Reabilitar botão após conclusão (sucesso ou erro)
    - _Requirements: 1.1, 1.2, 1.3_

  - [ ]* 3.2 Escrever testes unitários para `pages/login.ts`
    - Testar que submissão com credenciais válidas armazena JWT e redireciona para `#/dashboard`
    - Testar que erro 401 exibe mensagem "Credenciais inválidas"
    - Testar que botão fica disabled durante fetch
    - _Requirements: 1.1, 1.2, 1.3_

  - [ ]* 3.3 Escrever testes de propriedade para `pages/login.ts`
    - **Property 1: Login armazena JWT e redireciona**
    - **Validates: Requirements 1.2**
    - **Property 16: Botão de submissão desabilitado durante fetch em andamento**
    - **Validates: Requirements 10.4**

- [ ] 4. Checkpoint — Login
  - Verificar que `npm test` passa todos os testes até aqui
  - Testar manualmente o fluxo de login no browser

- [ ] 5. Dashboard — Cards de indicadores e gráfico de linha
  - [x] 5.1 Implementar `pages/dashboard.ts` — cards de indicadores
    - Buscar dados em `GET /api/dashboard` via `api.getDashboard()`
    - Exibir loading spinner nos cards enquanto a requisição estiver em andamento
    - Renderizar cards com: total de leads, receita acumulada (formatada em R$), taxa de conversão (formatada com 1 casa decimal + %), percentual de ocupação
    - Implementar funções utilitárias `formatCurrency(value)` e `formatPercent(value)` em `src/utils.ts`
    - Exibir mensagem de erro descritiva via toast se a requisição falhar
    - _Requirements: 2.1, 2.3, 2.4, 2.5_

  - [ ]* 5.2 Escrever testes unitários para funções de formatação em `utils.ts`
    - Testar `formatCurrency(0)` → `'R$ 0,00'`
    - Testar `formatCurrency(-150.5)` começa com `'R$'`
    - Testar `formatPercent(75.5)` → `'75,5%'`
    - _Requirements: 2.5_

  - [ ]* 5.3 Escrever testes de propriedade para funções de formatação
    - **Property 6: Formatação de valores monetários e percentuais**
    - **Validates: Requirements 2.5**

  - [x] 5.4 Implementar gráfico de linha com Canvas API em `pages/dashboard.ts`
    - Criar `<canvas>` e renderizar gráfico de linha com os dados de `evolucao_diaria`
    - Eixo X: datas; eixo Y: total de leads; linha conectando os pontos
    - Escalar os valores para caber no canvas; exibir labels de data no eixo X
    - _Requirements: 2.2_

- [ ] 6. Checkpoint — Dashboard
  - Verificar que `npm test` passa todos os testes
  - Verificar compilação sem erros com `npx tsc`

- [ ] 7. Leads — Listagem com filtros, paginação e exportação CSV
  - [x] 7.1 Implementar `pages/leads.ts` — tabela paginada
    - Buscar dados em `GET /api/leads` via `api.getLeads(params)`
    - Renderizar tabela com colunas: nome, whatsapp, cidade, origem, status, data de entrada
    - Implementar paginação: botões "Anterior" / "Próxima" atualizando `page` nos params e refazendo fetch
    - Clicar em linha navega para `#/leads/{id}` via `window.location.hash`
    - _Requirements: 3.1, 3.6, 5.1_

  - [x] 7.2 Implementar filtros na tela de leads
    - Adicionar `<select>` para `status`, `<select>` para `origem`, `<input>` para `cidade`, `<input type="date">` para `data_inicio` e `data_fim`
    - Cada mudança de filtro refaz o fetch com os parâmetros atualizados e reseta para `page: 1`
    - _Requirements: 3.2, 3.3, 3.4, 3.5_

  - [ ]* 7.3 Escrever testes de propriedade para filtros de leads
    - **Property 5: Filtros ativos são incluídos na URL de fetch**
    - **Validates: Requirements 3.2, 3.3, 3.4, 3.5, 3.6**

  - [x] 7.4 Implementar exportação CSV
    - Botão "Exportar CSV" chama `api.exportLeadsCSV(params)` com os filtros ativos
    - Criar `<a>` temporário com `URL.createObjectURL(blob)` e disparar clique para download
    - _Requirements: 3.7_

  - [x] 7.5 Implementar formulário de cadastro manual de lead (modal)
    - Botão "Novo Lead" abre modal via `openModal()` com formulário: nome*, whatsapp*, email, cidade, estado, status
    - Validar campos obrigatórios antes do fetch; exibir `<span class="field-error">` abaixo do campo
    - Submissão chama `api.createLeadManual(data)`; sucesso fecha modal, exibe toast e atualiza listagem
    - Erro 409 exibe toast "WhatsApp já cadastrado na base"
    - Desabilitar botão de submissão durante fetch
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 10.4_

  - [ ]* 7.6 Escrever testes de propriedade para formulário de lead manual
    - **Property 7: Validação de campos obrigatórios impede fetch**
    - **Validates: Requirements 4.4**
    - **Property 8: Criação de lead manual atualiza listagem**
    - **Validates: Requirements 4.2**
    - **Property 9: Clique em lead navega para rota de detalhe**
    - **Validates: Requirements 5.1**

- [ ] 8. Checkpoint — Leads
  - Verificar que `npm test` passa todos os testes
  - Verificar compilação sem erros com `npx tsc`

- [ ] 9. Lead Detail — Detalhe, histórico, edição de status e notificação WhatsApp
  - [x] 9.1 Implementar `pages/lead-detail.ts` — exibição de dados e histórico
    - Extrair `id` do hash (`#/leads/123` → `123`)
    - Buscar lead em `GET /api/leads/{id}` e histórico em `GET /api/leads/{id}/historico` em paralelo
    - Exibir todos os campos do lead
    - Exibir histórico ordenado por `data_alteracao` crescente: status anterior, status novo, responsável, data
    - Se API retornar 404: exibir "Lead não encontrado" com link de retorno para `#/leads`
    - _Requirements: 5.1, 5.2, 5.6_

  - [ ]* 9.2 Escrever testes de propriedade para histórico de lead
    - **Property 10: Histórico de lead exibido em ordem cronológica crescente**
    - **Validates: Requirements 5.2**

  - [x] 9.3 Implementar edição de status do lead
    - Formulário inline com `<select>` de status e botão "Salvar"
    - Submissão chama `api.updateLead(id, { status })`; sucesso exibe toast e atualiza dados exibidos
    - Desabilitar botão durante fetch
    - _Requirements: 5.3, 10.4_

  - [x] 9.4 Implementar notificação WhatsApp
    - Botão "Notificar WhatsApp" abre modal com `<textarea>` para mensagem
    - Submissão chama `api.notificarLead(id, mensagem)`; sucesso exibe toast de sucesso
    - Erro 502 exibe toast "Falha ao enviar mensagem. Tente novamente."
    - _Requirements: 5.4, 5.5_

- [ ] 10. Checkpoint — Lead Detail
  - Verificar que `npm test` passa todos os testes
  - Verificar compilação sem erros com `npx tsc`

- [x] 11. Usuários — CRUD completo (apenas admin)
  - [x] 11.1 Implementar `pages/usuarios.ts` — listagem
    - Buscar dados em `GET /api/usuarios` via `api.getUsuarios()`
    - Renderizar tabela com colunas: nome, email, perfil, status (ativo/inativo)
    - _Requirements: 6.1_

  - [x] 11.2 Implementar criação de usuário (modal)
    - Botão "Novo Usuário" abre modal com formulário: nome, email, senha, perfil (`<select>`)
    - Submissão chama `api.createUsuario(data)`; sucesso fecha modal, exibe toast e atualiza listagem
    - _Requirements: 6.2, 6.3_

  - [x] 11.3 Implementar edição de usuário (modal)
    - Botão "Editar" abre modal preenchido com dados do usuário
    - Submissão chama `api.updateUsuario(id, data)`; sucesso fecha modal, exibe toast e atualiza listagem
    - _Requirements: 6.4_

  - [x] 11.4 Implementar desativação de usuário
    - Botão "Desativar" chama `api.deleteUsuario(id)` após confirmação via `window.confirm()`
    - Sucesso atualiza status exibido para "inativo" via toast e re-render da linha
    - _Requirements: 6.5_

- [ ] 12. Checkpoint — Usuários
  - Verificar que `npm test` passa todos os testes
  - Verificar compilação sem erros com `npx tsc`

- [x] 13. Configuração — Formulário de edição (apenas admin)
  - [x] 13.1 Implementar `pages/configuracao.ts`
    - Buscar dados em `GET /api/configuracao` via `api.getConfiguracao()`
    - Renderizar formulário preenchido com: nome_evento, data_evento, capacidade_maxima, valor_ingresso, stone_hmac_secret, allowed_origins, whatsapp_api_url, whatsapp_token
    - Exibir `vagas_disponiveis` como campo somente leitura
    - Botão "Salvar" chama `api.updateConfiguracao(data)` com os campos modificados
    - Sucesso exibe toast de sucesso; erro exibe toast de erro sem perder dados do formulário
    - Desabilitar botão durante fetch
    - _Requirements: 7.1, 7.2, 7.3, 10.4_

- [ ] 14. Checkpoint — Configuração
  - Verificar que `npm test` passa todos os testes
  - Verificar compilação sem erros com `npx tsc`

- [x] 15. Custos — Listagem, resumo por categoria e CRUD completo
  - [x] 15.1 Implementar `pages/custos.ts` — listagem paginada e resumo
    - Buscar dados em `GET /api/custos` e `GET /api/custos/resumo` em paralelo
    - Renderizar tabela paginada com colunas: descrição, categoria, valor, data
    - Renderizar seção de resumo por categoria com total geral
    - _Requirements: 8.1, 8.2_

  - [x] 15.2 Implementar criação de custo (modal)
    - Botão "Novo Custo" abre modal com formulário: descrição*, categoria*, valor*, data, URL do comprovante
    - Validar campos obrigatórios antes do fetch; exibir `<span class="field-error">` abaixo do campo
    - Submissão chama `api.createCusto(data)`; sucesso fecha modal, exibe toast, atualiza listagem e resumo
    - Desabilitar botão durante fetch
    - _Requirements: 8.3, 8.4, 8.7, 10.4_

  - [ ]* 15.3 Escrever testes de propriedade para formulário de custo
    - **Property 7: Validação de campos obrigatórios impede fetch**
    - **Validates: Requirements 8.7**
    - **Property 16: Botão de submissão desabilitado durante fetch em andamento**
    - **Validates: Requirements 10.4**

  - [x] 15.4 Implementar edição de custo (modal)
    - Botão "Editar" abre modal preenchido com dados do custo
    - Submissão chama `api.updateCusto(id, data)`; sucesso fecha modal, exibe toast, atualiza listagem e resumo
    - _Requirements: 8.5_

  - [x] 15.5 Implementar exclusão de custo
    - Botão "Excluir" (apenas admin) chama `api.deleteCusto(id)` após confirmação via `window.confirm()`
    - Sucesso remove item da listagem e atualiza resumo via re-fetch
    - _Requirements: 8.6_

- [x] 16. Checkpoint Final — Verificação completa
  - Executar `npm test` e garantir que todos os testes passam
  - Executar `npx tsc` e garantir compilação sem erros
  - Verificar que todas as rotas funcionam corretamente no browser
  - Verificar responsividade em viewport de 768px

## Notas

- Tarefas marcadas com `*` são opcionais e podem ser puladas para MVP mais rápido
- Cada tarefa referencia requisitos específicos para rastreabilidade
- Checkpoints garantem validação incremental a cada fase
- Testes de propriedade validam invariantes universais com `fast-check`
- Testes unitários validam exemplos concretos e casos de borda
