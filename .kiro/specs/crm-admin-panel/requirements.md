# Documento de Requisitos — CRM Admin Panel

## Introdução

O CRM Admin Panel é a interface web administrativa do CRM Evolutions Brows. Trata-se de uma Single Page Application (SPA) construída com TypeScript puro (sem frameworks de UI), HTML e CSS nativos, que consome a API REST FastAPI já existente. O painel centraliza as operações da equipe comercial: autenticação, visualização de indicadores no dashboard, gestão de leads com histórico e notificações WhatsApp, gestão de usuários, configuração do evento e controle de custos.

## Glossário

- **Painel**: A aplicação frontend TypeScript puro em `frontend/`, compilada com `tsc`
- **API**: O backend FastAPI em `app/`, acessado via `fetch` nativo do browser
- **JWT**: Token de autenticação armazenado no `localStorage` do navegador, enviado no header `Authorization: Bearer <token>`
- **Lead**: Registro de potencial cliente ou cliente confirmado, gerenciado via `/api/leads`
- **HistoricoLead**: Sequência imutável de mudanças de status de um Lead
- **Usuario**: Membro da equipe com acesso ao Painel, com perfil `admin` ou `operacional`
- **Configuracao**: Registro único com parâmetros do evento (nome, data, capacidade, valor)
- **Custo**: Registro de despesa associada ao evento
- **Dashboard**: Tela com indicadores calculados retornados por `/api/dashboard`
- **Perfil**: Nível de acesso do Usuario — `admin` ou `operacional`
- **Status do Lead**: Estado no funil — `lead_captado`, `lead_aquecido`, `lead_morno`, `aguardando_pagamento`, `pagamento_realizado`, `nao_convertido`, `lead_frio`
- **Rota Privada**: Qualquer rota hash do Painel que exige JWT válido para acesso
- **Rota Pública**: Apenas a tela de Login (`#/login`), acessível sem autenticação
- **Hash Route**: Rota baseada em `window.location.hash` (ex: `#/dashboard`, `#/leads`)

---

## Requisitos

### Requisito 1: Autenticação — Login e Proteção de Rotas

**User Story:** Como membro da equipe comercial, quero fazer login com e-mail e senha, para que eu possa acessar o painel com segurança.

#### Critérios de Aceitação

1. THE Painel SHALL exibir um formulário de login com campos `email` e `senha` na rota hash `#/login`.
2. WHEN o usuário submete o formulário de login com credenciais válidas, THE Painel SHALL enviar `POST /api/auth/login` via `fetch`, armazenar o JWT retornado no `localStorage` e redirecionar para `#/dashboard`.
3. IF a API retornar HTTP 401 ao tentar login, THEN THE Painel SHALL exibir uma mensagem de erro "Credenciais inválidas" sem redirecionar.
4. WHEN o usuário acessa qualquer Rota Privada sem JWT válido no `localStorage`, THE Painel SHALL redirecionar automaticamente para `#/login`.
5. WHEN o usuário clica em "Sair", THE Painel SHALL remover o JWT do `localStorage` e redirecionar para `#/login`.
6. WHILE o JWT estiver presente no `localStorage`, THE Painel SHALL incluir o header `Authorization: Bearer <token>` em todas as requisições `fetch` à API.
7. IF a API retornar HTTP 401 em qualquer requisição autenticada, THEN THE Painel SHALL remover o JWT do `localStorage` e redirecionar para `#/login`.

---

### Requisito 2: Dashboard — Indicadores e Gráfico

**User Story:** Como membro da equipe comercial, quero visualizar indicadores do evento em tempo real, para que eu possa tomar decisões baseadas em dados.

#### Critérios de Aceitação

1. WHEN o usuário acessa a rota `#/dashboard`, THE Painel SHALL buscar os dados em `GET /api/dashboard` e exibir cards com os seguintes indicadores: total de leads, receita acumulada, taxa de conversão e percentual de ocupação.
2. WHEN os dados do dashboard são carregados com sucesso, THE Painel SHALL renderizar um gráfico de linha com a evolução diária de leads usando Canvas API nativo ou SVG inline.
3. WHILE a requisição ao dashboard estiver em andamento, THE Painel SHALL exibir um indicador visual de carregamento nos cards.
4. IF a requisição a `GET /api/dashboard` retornar erro, THEN THE Painel SHALL exibir uma mensagem de erro descritiva sem travar a interface.
5. THE Painel SHALL formatar valores monetários em reais (R$) e percentuais com uma casa decimal nos cards do dashboard.

---

### Requisito 3: Leads — Listagem e Filtros

**User Story:** Como membro da equipe comercial, quero consultar e filtrar a lista de leads, para que eu possa acompanhar o funil e priorizar ações.

#### Critérios de Aceitação

1. WHEN o usuário acessa a rota `#/leads`, THE Painel SHALL buscar os dados em `GET /api/leads` e exibir uma tabela paginada com as colunas: nome, whatsapp, cidade, origem, status e data de entrada.
2. WHEN o usuário seleciona um valor no filtro de `status`, THE Painel SHALL refazer a requisição a `GET /api/leads` com o parâmetro `status` correspondente e atualizar a tabela.
3. WHEN o usuário seleciona um valor no filtro de `origem`, THE Painel SHALL refazer a requisição com o parâmetro `origem` correspondente e atualizar a tabela.
4. WHEN o usuário preenche o campo de filtro `cidade`, THE Painel SHALL refazer a requisição com o parâmetro `cidade` correspondente e atualizar a tabela.
5. WHEN o usuário preenche os campos `data_inicio` e/ou `data_fim`, THE Painel SHALL refazer a requisição com os parâmetros de data correspondentes e atualizar a tabela.
6. WHEN o usuário navega entre páginas da tabela, THE Painel SHALL refazer a requisição com os parâmetros `page` e `page_size` atualizados.
7. WHEN o usuário clica em "Exportar CSV", THE Painel SHALL disparar uma requisição a `GET /api/leads/export` com os filtros ativos e iniciar o download do arquivo retornado.

---

### Requisito 4: Leads — Cadastro Manual

**User Story:** Como membro da equipe comercial, quero cadastrar leads manualmente, para que contatos captados fora da landing page sejam incluídos na base.

#### Critérios de Aceitação

1. WHEN o usuário clica em "Novo Lead" na tela de leads, THE Painel SHALL exibir um formulário com os campos: nome (obrigatório), whatsapp (obrigatório), email, cidade, estado e status.
2. WHEN o usuário submete o formulário de cadastro manual com dados válidos, THE Painel SHALL enviar `POST /api/leads/manual` via `fetch` e, em caso de sucesso (HTTP 201), fechar o formulário e atualizar a listagem.
3. IF a API retornar HTTP 409 ao cadastrar um lead manual, THEN THE Painel SHALL exibir a mensagem "WhatsApp já cadastrado na base".
4. IF o usuário submeter o formulário sem preencher os campos obrigatórios `nome` ou `whatsapp`, THEN THE Painel SHALL exibir mensagens de validação nos campos correspondentes sem enviar a requisição.

---

### Requisito 5: Leads — Detalhe, Histórico e Notificação

**User Story:** Como membro da equipe comercial, quero visualizar o detalhe de um lead com seu histórico e enviar notificações WhatsApp, para que eu possa acompanhar e comunicar cada negociação.

#### Critérios de Aceitação

1. WHEN o usuário clica em um lead na tabela, THE Painel SHALL navegar para a rota `#/leads/{id}` e exibir todos os campos do lead retornados por `GET /api/leads/{id}`.
2. WHEN a tela de detalhe do lead é carregada, THE Painel SHALL buscar e exibir o histórico de status em `GET /api/leads/{id}/historico` em ordem cronológica crescente, mostrando status anterior, status novo, responsável e data.
3. WHEN o usuário altera o status do lead no formulário de edição e confirma, THE Painel SHALL enviar `PATCH /api/leads/{id}` via `fetch` e atualizar os dados exibidos em caso de sucesso.
4. WHEN o usuário clica em "Notificar WhatsApp" e preenche a mensagem, THE Painel SHALL enviar `POST /api/leads/{id}/notificar` via `fetch` com o campo `mensagem`.
5. IF a API retornar HTTP 502 ao enviar notificação WhatsApp, THEN THE Painel SHALL exibir uma mensagem de erro "Falha ao enviar mensagem. Tente novamente."
6. IF a API retornar HTTP 404 ao carregar o detalhe do lead, THEN THE Painel SHALL exibir uma mensagem "Lead não encontrado" e oferecer link de retorno à listagem.

---

### Requisito 6: Usuários — Gestão (apenas admin)

**User Story:** Como administrador, quero gerenciar os usuários da equipe comercial, para que apenas pessoas autorizadas acessem o sistema.

#### Critérios de Aceitação

1. WHEN o usuário com perfil `admin` acessa a rota `#/usuarios`, THE Painel SHALL buscar e exibir a lista de usuários retornada por `GET /api/usuarios` com as colunas: nome, email, perfil e status (ativo/inativo).
2. WHEN o usuário admin clica em "Novo Usuário", THE Painel SHALL exibir um formulário com os campos: nome, email, senha e perfil.
3. WHEN o usuário admin submete o formulário de criação com dados válidos, THE Painel SHALL enviar `POST /api/usuarios` via `fetch` e, em caso de sucesso, atualizar a listagem.
4. WHEN o usuário admin clica em "Editar" em um usuário existente, THE Painel SHALL exibir o formulário preenchido e, ao confirmar, enviar `PATCH /api/usuarios/{id}` via `fetch`.
5. WHEN o usuário admin clica em "Desativar" em um usuário ativo, THE Painel SHALL enviar `DELETE /api/usuarios/{id}` via `fetch` e atualizar o status exibido para "inativo" em caso de sucesso.
6. WHERE o perfil do usuário autenticado for `operacional`, THE Painel SHALL ocultar o item de menu "Usuários" e redirecionar para `#/dashboard` caso a rota `#/usuarios` seja acessada diretamente.

---

### Requisito 7: Configuração do Evento

**User Story:** Como administrador, quero editar os parâmetros do evento, para que o sistema reflita as informações corretas de capacidade e valor.

#### Critérios de Aceitação

1. WHEN o usuário com perfil `admin` acessa a rota `#/configuracao`, THE Painel SHALL buscar e exibir o formulário preenchido com os dados retornados por `GET /api/configuracao`.
2. WHEN o usuário admin altera campos do formulário e clica em "Salvar", THE Painel SHALL enviar `PATCH /api/configuracao` via `fetch` com os campos modificados e exibir mensagem de sucesso em caso de HTTP 200.
3. IF a API retornar erro ao salvar a configuração, THEN THE Painel SHALL exibir uma mensagem de erro descritiva sem perder os dados preenchidos no formulário.
4. WHERE o perfil do usuário autenticado for `operacional`, THE Painel SHALL ocultar o item de menu "Configuração" e redirecionar para `#/dashboard` caso a rota `#/configuracao` seja acessada diretamente.

---

### Requisito 8: Custos — Gestão Completa

**User Story:** Como administrador, quero registrar e gerenciar os custos do evento, para que eu possa acompanhar o resultado financeiro.

#### Critérios de Aceitação

1. WHEN o usuário acessa a rota `#/custos`, THE Painel SHALL buscar e exibir a lista paginada de custos retornada por `GET /api/custos` com as colunas: descrição, categoria, valor e data.
2. WHEN a tela de custos é carregada, THE Painel SHALL buscar e exibir o resumo por categoria retornado por `GET /api/custos/resumo`, incluindo o total geral.
3. WHEN o usuário clica em "Novo Custo", THE Painel SHALL exibir um formulário com os campos: descrição (obrigatório), categoria (obrigatório), valor (obrigatório), data e URL do comprovante.
4. WHEN o usuário submete o formulário de custo com dados válidos, THE Painel SHALL enviar `POST /api/custos` via `fetch` e, em caso de sucesso, atualizar a listagem e o resumo.
5. WHEN o usuário clica em "Editar" em um custo, THE Painel SHALL exibir o formulário preenchido e, ao confirmar, enviar `PATCH /api/custos/{id}` via `fetch`.
6. WHEN o usuário com perfil `admin` clica em "Excluir" em um custo e confirma a ação, THE Painel SHALL enviar `DELETE /api/custos/{id}` via `fetch` e remover o item da listagem em caso de sucesso.
7. IF o usuário submeter o formulário de custo sem preencher os campos obrigatórios, THEN THE Painel SHALL exibir mensagens de validação nos campos correspondentes sem enviar a requisição.

---

### Requisito 9: Navegação e Layout Geral

**User Story:** Como membro da equipe comercial, quero uma navegação clara e consistente, para que eu possa transitar entre as seções do painel com eficiência.

#### Critérios de Aceitação

1. THE Painel SHALL exibir uma barra lateral de navegação com links para: Dashboard, Leads, Usuários (apenas admin), Configuração (apenas admin) e Custos, em todas as Rotas Privadas.
2. WHEN o usuário navega entre rotas hash, THE Painel SHALL destacar visualmente o item de menu correspondente à rota ativa.
3. THE Painel SHALL exibir o nome e perfil do usuário autenticado na barra de navegação, obtidos via `GET /api/auth/me` após o login.
4. WHILE qualquer requisição `fetch` estiver em andamento, THE Painel SHALL exibir um indicador visual de carregamento na interface correspondente.
5. THE Painel SHALL ser responsivo, adaptando o layout para telas com largura mínima de 768px.

---

### Requisito 10: Tratamento de Erros e Feedback ao Usuário

**User Story:** Como membro da equipe comercial, quero receber feedback claro sobre o resultado das minhas ações, para que eu saiba quando uma operação foi concluída ou falhou.

#### Critérios de Aceitação

1. WHEN uma operação de criação ou edição é concluída com sucesso, THE Painel SHALL exibir uma notificação toast de sucesso visível por pelo menos 3 segundos.
2. IF qualquer requisição à API retornar erro HTTP 4xx ou 5xx (exceto 401 tratado pelo Requisito 1), THEN THE Painel SHALL exibir uma mensagem de erro descritiva ao usuário via toast.
3. IF a conexão com a API falhar (erro de rede), THEN THE Painel SHALL exibir a mensagem "Não foi possível conectar ao servidor. Verifique sua conexão."
4. THE Painel SHALL desabilitar botões de submissão de formulários enquanto uma requisição `fetch` estiver em andamento, para evitar envios duplicados.
