# Documento de Requisitos — CRM Evolutions Brows

## Introdução

O CRM Evolutions Brows é um sistema de gestão comercial voltado para eventos de capacitação profissional (cursos/workshops de design de sobrancelhas). O sistema centraliza a captação, qualificação e conversão de leads, integrando-se com a plataforma de pagamentos Stone via webhook, com APIs de WhatsApp para notificações manuais, e expondo um painel administrativo completo para equipes de vendas e administração.

O sistema é composto por uma API REST (FastAPI + PostgreSQL + Redis) e um SPA frontend (TypeScript vanilla) servido via nginx, orquestrados por Docker Compose.

---

## Glossário

- **Lead**: Potencial cliente que demonstrou interesse no evento, identificado unicamente pelo número de WhatsApp.
- **Status_Lead**: Estado atual de um lead no funil de vendas (ver enumeração completa em Requisito 3).
- **Origem_Lead**: Canal pelo qual o lead entrou no sistema (`landing_page`, `manual`, `stone`).
- **Historico_Lead**: Registro imutável de cada transição de status de um lead.
- **Custo**: Despesa registrada associada ao evento, categorizada por tipo.
- **Configuracao**: Registro único de configuração global do evento e integrações.
- **Usuario**: Operador do sistema com perfil `admin` ou `operacional`.
- **Sistema**: A API FastAPI e o frontend SPA em conjunto.
- **API**: O serviço FastAPI rodando na porta 8000.
- **Frontend**: O SPA TypeScript servido pelo nginx na porta 80.
- **Redis**: Serviço de cache e rate limiting distribuído.
- **Stone**: Plataforma de pagamentos integrada via webhook HMAC-SHA256.
- **JWT**: JSON Web Token usado para autenticação stateless.
- **BRT**: Fuso horário de Brasília (UTC-3), usado em todos os timestamps do sistema.
- **Seed**: Processo de inicialização automática de dados padrão no startup.
- **Soft_Delete**: Desativação lógica de um registro sem remoção física do banco.

---

## Requisitos

### Requisito 1: Autenticação e Autorização

**User Story:** Como operador do sistema, quero autenticar-me com e-mail e senha para acessar o painel de forma segura.

#### Critérios de Aceitação

1. WHEN um usuário envia `POST /api/auth/login` com `email` e `senha` válidos, THE Sistema SHALL retornar um `access_token` JWT (expiração configurável via `ACCESS_TOKEN_EXPIRE_MINUTES`, padrão 60 minutos) e um `refresh_token` JWT (expiração configurável via `REFRESH_TOKEN_EXPIRE_DAYS`, padrão 7 dias), ambos com `token_type: "bearer"`.
2. WHEN um usuário envia credenciais inválidas ou o usuário está inativo (`ativo = false`), THE Sistema SHALL retornar HTTP 401 com `detail: "Credenciais inválidas"`.
3. THE Sistema SHALL usar bcrypt para armazenar e verificar senhas, nunca armazenando a senha em texto plano.
4. THE Sistema SHALL executar a verificação de hash mesmo quando o usuário não existe (hash dummy pré-computado), eliminando timing attacks por enumeração de usuários.
5. WHEN o endpoint `/api/auth/login` recebe mais de 10 requisições por minuto do mesmo IP, THE Sistema SHALL retornar HTTP 429 (rate limit via slowapi + Redis).
6. WHEN um token JWT válido é enviado no header `Authorization: Bearer <token>`, THE Sistema SHALL autenticar o usuário e permitir acesso aos endpoints protegidos.
7. WHEN um token JWT expirado, malformado ou ausente é enviado, THE Sistema SHALL retornar HTTP 401 com `detail: "Token inválido ou expirado"`.
8. WHEN o usuário autenticado tem `ativo = false`, THE Sistema SHALL retornar HTTP 401 com `detail: "Usuário não encontrado"` mesmo com token válido.
9. THE Sistema SHALL expor `GET /api/auth/me` que retorna os dados do usuário autenticado (id, nome, email, perfil, ativo, criado_em).
10. WHERE o perfil do usuário é `operacional`, THE Sistema SHALL bloquear acesso aos endpoints de gestão de usuários e configuração do evento com HTTP 403.
11. WHERE o perfil do usuário é `admin`, THE Sistema SHALL permitir acesso a todos os endpoints da API.
12. THE JWT SHALL usar o algoritmo HS256 com chave secreta configurável via variável de ambiente `JWT_SECRET_KEY`.

---

### Requisito 2: Gestão de Usuários

**User Story:** Como administrador, quero gerenciar os operadores do sistema para controlar quem tem acesso e com qual nível de permissão.

#### Critérios de Aceitação

1. THE Sistema SHALL restringir todos os endpoints de `/api/usuarios` exclusivamente a usuários com perfil `admin`.
2. WHEN um admin envia `GET /api/usuarios`, THE Sistema SHALL retornar a lista completa de todos os usuários (ativos e inativos), incluindo campos: id, nome, email, perfil, ativo, criado_em.
3. WHEN um admin envia `POST /api/usuarios` com nome, email, senha e perfil válidos, THE Sistema SHALL criar o usuário com senha armazenada como hash bcrypt e retornar HTTP 201 com os dados do usuário criado.
4. WHEN um admin envia `PATCH /api/usuarios/{id}` com campos opcionais (nome, email, perfil, ativo), THE Sistema SHALL atualizar apenas os campos enviados (partial update) e retornar o usuário atualizado.
5. WHEN um admin envia `DELETE /api/usuarios/{id}`, THE Sistema SHALL realizar soft delete (setar `ativo = false`) sem remover o registro do banco, retornando HTTP 204.
6. WHEN um admin tenta acessar um usuário com `{id}` inexistente via PATCH ou DELETE, THE Sistema SHALL retornar HTTP 404 com `detail: "Usuário não encontrado"`.
7. THE Sistema SHALL suportar dois perfis de usuário: `admin` (acesso total) e `operacional` (acesso restrito).
8. THE Sistema SHALL executar o Seed automático no startup criando o usuário admin padrão (`admin@evolutions.com` / `admin123`) caso nenhum usuário admin exista.
9. WHEN o frontend carrega a página de Usuários, THE Frontend SHALL exibir a tabela com colunas: Nome, E-mail, Perfil, Status (Ativo/Inativo) e Ações (Editar, Desativar).
10. WHEN o usuário está inativo, THE Frontend SHALL ocultar o botão "Desativar" na linha correspondente.
11. WHEN um admin cria ou edita um usuário via modal no frontend, THE Frontend SHALL validar que e-mail é obrigatório e senha é obrigatória na criação, exibindo mensagens de erro inline.
12. WHERE o perfil do usuário logado é `operacional`, THE Frontend SHALL ocultar o item "Usuários" na sidebar e redirecionar para `#/dashboard` se tentar acessar `#/usuarios` diretamente.

---

### Requisito 3: Gestão de Leads — Funil de Vendas

**User Story:** Como operador, quero gerenciar leads no funil de vendas para acompanhar o progresso de cada potencial cliente até a conversão.

#### Critérios de Aceitação

1. THE Sistema SHALL suportar exatamente 7 status de lead, formando o funil de vendas:
   - `lead_captado` — lead recém-captado (status inicial padrão)
   - `lead_aquecido` — lead em processo de aquecimento
   - `lead_morno` — lead com interesse moderado
   - `aguardando_pagamento` — lead que iniciou processo de compra
   - `pagamento_realizado` — lead convertido (pagamento confirmado)
   - `nao_convertido` — lead que não converteu
   - `lead_frio` — lead sem engajamento

2. THE Sistema SHALL suportar 3 origens de lead:
   - `landing_page` — captado via formulário público da landing page
   - `manual` — cadastrado manualmente por um operador autenticado
   - `stone` — criado automaticamente via webhook de pagamento Stone

3. THE Lead SHALL ter os seguintes campos obrigatórios: `nome` (string, mín. 2 chars, máx. 150 chars), `whatsapp` (string, máx. 20 chars, único no sistema), `origem` (enum), `status` (enum).

4. THE Lead SHALL ter os seguintes campos opcionais: `email`, `cidade`, `estado` (máx. 2 chars), `valor_pago` (Decimal 10,2), `data_pagamento` (DateTime), `id_transacao_stone` (string, único), `utm_source`, `utm_medium`, `utm_campaign`, `criado_por` (FK usuario), `atualizado_em` (DateTime).

5. THE Sistema SHALL usar o fuso horário BRT (UTC-3) para todos os timestamps de leads (`data_entrada`, `data_pagamento`, `atualizado_em`).

6. WHEN dois leads tentam ser cadastrados com o mesmo `whatsapp`, THE Sistema SHALL retornar HTTP 409 com `detail: "Whatsapp já cadastrado"`.

7. WHEN dois leads tentam ser cadastrados com o mesmo `id_transacao_stone`, THE Sistema SHALL rejeitar a duplicata (constraint unique no banco).

8. WHEN um operador atualiza o status de um lead via `PATCH /api/leads/{id}`, THE Sistema SHALL registrar automaticamente uma entrada em `historico_lead` com: `status_anterior`, `status_novo`, `alterado_por` (id do usuário), `alterado_por_label` (nome do usuário), `data_alteracao` (BRT) — somente se o status efetivamente mudou.

9. WHEN o webhook Stone processa um pagamento, THE Sistema SHALL registrar a transição de status no histórico com `alterado_por_label = "stone"` e `alterado_por = null`.

10. THE Sistema SHALL retornar o histórico de um lead via `GET /api/leads/{id}/historico` ordenado por `data_alteracao` ascendente.

---

### Requisito 4: Captação de Leads via Landing Page

**User Story:** Como visitante da landing page, quero me cadastrar como interessado no evento para receber informações e garantir minha vaga.

#### Critérios de Aceitação

1. THE Sistema SHALL expor `POST /api/leads` como endpoint público (sem autenticação) para captação de leads via landing page.
2. WHEN um visitante envia `POST /api/leads` com nome, whatsapp e email válidos, THE Sistema SHALL criar o lead com `origem = "landing_page"` e `status = "lead_captado"` e retornar HTTP 201.
3. THE Sistema SHALL aceitar opcionalmente os campos: `cidade`, `estado`, `utm_source`, `utm_medium`, `utm_campaign` no payload de criação via landing page.
4. WHEN o endpoint `POST /api/leads` recebe mais de 10 requisições por minuto do mesmo IP, THE Sistema SHALL retornar HTTP 429 (rate limit via slowapi + Redis).
5. WHEN um visitante tenta cadastrar um WhatsApp já existente, THE Sistema SHALL retornar HTTP 409 com `detail: "Whatsapp já cadastrado"`.
6. WHEN o campo `nome` tem menos de 2 caracteres ou mais de 150 caracteres, THE Sistema SHALL retornar HTTP 422 com detalhe de validação.
7. WHEN o campo `whatsapp` tem mais de 20 caracteres, THE Sistema SHALL retornar HTTP 422 com detalhe de validação.
8. WHEN o campo `email` tem mais de 254 caracteres, THE Sistema SHALL retornar HTTP 422 com detalhe de validação.

---

### Requisito 5: Listagem, Busca e Filtros de Leads

**User Story:** Como operador, quero listar, buscar e filtrar leads para encontrar rapidamente os contatos que preciso trabalhar.

#### Critérios de Aceitação

1. WHEN um operador autenticado envia `GET /api/leads`, THE Sistema SHALL retornar uma lista paginada de leads com campos: items (array), total, page, page_size.
2. THE Sistema SHALL suportar os seguintes filtros opcionais via query string: `status` (enum), `origem` (enum), `cidade` (match exato), `nome` (busca case-insensitive com ILIKE `%nome%`), `data_inicio` (date), `data_fim` (date).
3. THE Sistema SHALL ordenar os leads por `data_entrada` descendente (mais recentes primeiro) por padrão.
4. THE Sistema SHALL suportar paginação com parâmetros `page` (mín. 1, padrão 1) e `page_size` (mín. 1, máx. 100, padrão 20).
5. WHEN `data_inicio` é fornecida, THE Sistema SHALL filtrar leads com `data_entrada >= datetime.combine(data_inicio, 00:00:00)`.
6. WHEN `data_fim` é fornecida, THE Sistema SHALL filtrar leads com `data_entrada <= datetime.combine(data_fim, 23:59:59.999999)`.
7. WHEN um operador acessa `GET /api/leads/{id}`, THE Sistema SHALL retornar todos os campos do lead ou HTTP 404 se não encontrado.
8. WHEN um operador envia `PATCH /api/leads/{id}` com campos opcionais (nome, status, email, cidade, estado, valor_pago, data_pagamento), THE Sistema SHALL atualizar apenas os campos enviados.
9. WHEN o frontend renderiza a listagem de leads, THE Frontend SHALL exibir colunas: Nome, WhatsApp, E-mail, Cidade, Origem, Status (badge colorido), Data de Entrada.
10. WHEN o usuário clica em uma linha da tabela de leads, THE Frontend SHALL navegar para `#/leads/{id}`.
11. THE Frontend SHALL implementar debounce de 400ms nos campos de busca por nome e cidade para evitar requisições excessivas.
12. WHEN o frontend alterna a ordem via botão "↓ Mais recentes / ↑ Mais antigos", THE Frontend SHALL inverter a ordem das linhas já carregadas sem nova requisição ao servidor.
13. WHEN não há leads com os filtros aplicados, THE Frontend SHALL exibir estado vazio com ícone e mensagem "Nenhum lead encontrado com os filtros aplicados."

---

### Requisito 6: Cadastro Manual de Leads

**User Story:** Como operador, quero cadastrar leads manualmente no sistema para registrar contatos captados fora da landing page.

#### Critérios de Aceitação

1. WHEN um operador autenticado envia `POST /api/leads/manual`, THE Sistema SHALL criar o lead com `origem = "manual"`, registrar `criado_por` com o id do usuário autenticado, e retornar HTTP 201.
2. THE Sistema SHALL aceitar no payload manual: nome (obrigatório), whatsapp (obrigatório), email (obrigatório no schema base), cidade, estado, status (enum, padrão `lead_captado`), utm_source, utm_medium, utm_campaign.
3. WHEN o WhatsApp já existe no sistema, THE Sistema SHALL retornar HTTP 409 com `detail: "Whatsapp já cadastrado"`.
4. WHEN o frontend exibe o modal de novo lead, THE Frontend SHALL validar inline que nome e WhatsApp são obrigatórios antes de submeter.
5. WHEN o frontend detecta erro 409 na resposta, THE Frontend SHALL exibir toast de erro "WhatsApp já cadastrado na base."
6. THE Frontend SHALL oferecer seleção de status inicial no formulário de cadastro manual, com todos os 7 status disponíveis.

---

### Requisito 7: Detalhe do Lead e Alteração de Status

**User Story:** Como operador, quero visualizar todos os dados de um lead e alterar seu status para manter o funil atualizado.

#### Critérios de Aceitação

1. WHEN o frontend carrega `#/leads/{id}`, THE Frontend SHALL buscar em paralelo os dados do lead (`GET /api/leads/{id}`) e o histórico (`GET /api/leads/{id}/historico`).
2. THE Frontend SHALL exibir na página de detalhe: dados completos do lead (WhatsApp, e-mail, cidade/UF, origem, valor pago, data entrada, data pagamento, ID transação Stone, UTMs), formulário de alteração de status, e tabela de histórico.
3. WHEN o operador seleciona um novo status e submete o formulário, THE Frontend SHALL enviar `PATCH /api/leads/{id}` com o novo status e recarregar a página de detalhe após sucesso.
4. THE Frontend SHALL exibir o histórico de status com colunas: De (status anterior com badge), Para (status novo com badge), Por (nome do alterador ou "stone"), Data (formatada com hora).
5. WHEN o histórico está vazio, THE Frontend SHALL exibir estado vazio com ícone e mensagem "Nenhuma alteração registrada."
6. WHEN o lead não é encontrado (404), THE Frontend SHALL exibir mensagem de erro e link para voltar à listagem.
7. THE Frontend SHALL exibir o status atual do lead como badge colorido no cabeçalho da página.

---

### Requisito 8: Exportação CSV de Leads

**User Story:** Como operador, quero exportar a lista de leads em CSV para análise em planilhas externas.

#### Critérios de Aceitação

1. WHEN um operador autenticado envia `GET /api/leads/export`, THE Sistema SHALL retornar um arquivo CSV com `Content-Type: text/csv` e `Content-Disposition: attachment; filename="leads_export.csv"`.
2. THE CSV SHALL conter as colunas: id, nome, whatsapp, email, cidade, estado, origem, status, valor_pago, data_entrada, data_pagamento, utm_source, utm_medium, utm_campaign.
3. THE Sistema SHALL aceitar o filtro opcional `status` via query string para exportar apenas leads de um status específico.
4. WHEN o frontend aciona a exportação, THE Frontend SHALL aplicar os mesmos filtros ativos na listagem atual (status, origem, cidade, nome, data_inicio, data_fim) na requisição de exportação.
5. WHEN o download é concluído, THE Frontend SHALL criar um link temporário, acionar o download com nome `leads_export_{YYYY-MM-DD}.csv` e revogar a URL do objeto.

---

### Requisito 9: Notificação WhatsApp Manual

**User Story:** Como operador, quero enviar mensagens WhatsApp manualmente para leads para comunicar promoções ou informações do evento.

#### Critérios de Aceitação

1. WHEN um operador autenticado envia `POST /api/leads/{id}/notificar` com `mensagem`, THE Sistema SHALL substituir a variável `{nome}` pelo nome do lead e enviar via API WhatsApp configurada.
2. THE Sistema SHALL enviar a mensagem via HTTP POST para `WHATSAPP_API_URL` com payload `{"phone": whatsapp, "message": mensagem}` e header `Authorization: Bearer {WHATSAPP_TOKEN}`.
3. WHEN o envio é bem-sucedido, THE Sistema SHALL retornar `{"status": "enviado"}`.
4. WHEN o envio falha (erro HTTP na API WhatsApp), THE Sistema SHALL retornar HTTP 502 com `detail: "Falha ao enviar mensagem WhatsApp"`.
5. WHEN `WHATSAPP_API_URL` não está configurado, THE Sistema SHALL logar um warning e retornar `False` (falha silenciosa no serviço, mas o endpoint retornará 502).
6. WHEN o lead não existe, THE Sistema SHALL retornar HTTP 404 antes de tentar o envio.
7. THE Frontend SHALL abrir um modal com textarea para composição da mensagem, exibindo instrução sobre o uso de `{nome}` como variável.
8. WHEN o envio falha com erro 502, THE Frontend SHALL exibir toast "Falha ao enviar mensagem. Tente novamente."

---

### Requisito 10: Webhook Stone — Integração de Pagamentos

**User Story:** Como sistema, quero receber notificações de pagamento da Stone para atualizar automaticamente o status dos leads convertidos.

#### Critérios de Aceitação

1. THE Sistema SHALL expor `POST /api/webhook/stone` como endpoint público (sem autenticação JWT) para receber eventos de pagamento da Stone.
2. WHEN o webhook recebe uma requisição, THE Sistema SHALL validar a assinatura HMAC-SHA256 lendo o header `X-Stone-Signature` e comparando com `hmac.new(secret, body, sha256).hexdigest()`.
3. THE Sistema SHALL usar `hmac.compare_digest` para comparação de assinaturas, prevenindo timing attacks.
4. WHEN a assinatura é inválida ou ausente, THE Sistema SHALL retornar HTTP 401 com `detail: "Assinatura inválida"`.
5. THE Sistema SHALL buscar o segredo HMAC primeiro no campo `stone_hmac_secret` da tabela `configuracao`; se ausente, usar a variável de ambiente `STONE_HMAC_SECRET`.
6. WHEN `stone_hmac_secret` não está configurado em nenhuma fonte, THE Sistema SHALL retornar HTTP 503 com `detail: "Webhook Stone não configurado"`.
7. WHEN o payload contém um `id` de transação já processado (campo `id_transacao_stone` já existe no banco), THE Sistema SHALL retornar `{"status": "already_processed"}` sem modificar dados (idempotência).
8. WHEN o payload contém email ou whatsapp de um lead existente, THE Sistema SHALL atualizar o lead: `status = "pagamento_realizado"`, `valor_pago = amount / 100`, `data_pagamento = now_brt()`, `id_transacao_stone = id`.
9. WHEN o lead é encontrado por email, THE Sistema SHALL priorizar a busca por email; se não encontrado, buscar por whatsapp.
10. WHEN nenhum lead existente é encontrado pelo email ou whatsapp do payload, THE Sistema SHALL criar um novo lead com `origem = "stone"`, `status = "aguardando_pagamento"`, usando email ou whatsapp como nome se disponível, ou "Desconhecido".
11. WHEN o pagamento é processado com sucesso (lead existente ou novo), THE Sistema SHALL retornar `{"status": "processed"}`.
12. THE Sistema SHALL registrar a transição de status no `historico_lead` com `alterado_por_label = "stone"` para todos os leads atualizados via webhook.

---

### Requisito 11: Dashboard — Indicadores Financeiros e Comerciais

**User Story:** Como gestor, quero visualizar indicadores consolidados do evento em tempo real para tomar decisões comerciais e financeiras.

#### Critérios de Aceitação

1. WHEN um usuário autenticado acessa `GET /api/dashboard`, THE Sistema SHALL retornar os seguintes indicadores calculados em tempo real (ou do cache Redis):
   - `total_leads`: contagem total de leads
   - `leads_por_status`: dicionário `{status: contagem}` para todos os status presentes
   - `leads_por_origem`: dicionário `{origem: contagem}` para todas as origens presentes
   - `receita_acumulada`: soma de `valor_pago` de todos os leads com `status = "pagamento_realizado"`
   - `receita_potencial`: contagem de leads ativos (captado + aquecido + morno + aguardando_pagamento) × `valor_ingresso` da configuração
   - `total_pagamentos_pendentes`: contagem de leads com `status = "aguardando_pagamento"`
   - `ticket_medio`: `receita_acumulada / count_convertidos` (0 se nenhum convertido)
   - `taxa_conversao`: `(count_convertidos / total_leads) * 100` (0 se total_leads = 0)
   - `percentual_ocupacao`: `(count_convertidos / capacidade_maxima) * 100` (0 se capacidade não configurada)
   - `evolucao_diaria`: array `[{data: "YYYY-MM-DD", total: N}]` dos últimos 30 dias
   - `tempo_medio_conversao_dias`: média de `(data_pagamento - data_entrada).days` para leads convertidos com data_pagamento preenchida (null se nenhum)
   - `total_custos`: soma de todos os custos registrados
   - `resultado_financeiro`: `receita_acumulada - total_custos` (positivo = lucro, negativo = prejuízo)

2. THE Sistema SHALL aceitar filtros opcionais `data_inicio` e `data_fim` para restringir o período dos indicadores de leads (exceto `total_custos` que é sempre global).

3. THE Sistema SHALL armazenar o resultado do dashboard no Redis com TTL configurável via `DASHBOARD_CACHE_TTL` (padrão 30 segundos), usando chave `dashboard:{data_inicio}:{data_fim}`.

4. WHEN o Redis está indisponível, THE Sistema SHALL calcular o dashboard diretamente do banco sem falhar (degradação graciosa).

5. THE Frontend SHALL exibir 4 cards KPI: "Total de Leads" (com sub-info de aguardando pagamento), "Receita Acumulada" (com sub-info de receita potencial), "Taxa de Conversão" (com sub-info de ticket médio), "Ocupação do Evento" (com sub-info de tempo médio de conversão em dias).

6. THE Frontend SHALL exibir um card de "Resultado Financeiro do Evento" separado, mostrando o valor absoluto, indicando Lucro (verde, ✅) ou Prejuízo (vermelho, ⚠️), com sub-info de receita e custos.

7. THE Frontend SHALL exibir 4 gráficos renderizados via Canvas API nativo (sem bibliotecas externas):
   - "Evolução Diária de Leads" (barras ou linha, alternável por botão)
   - "Leads por Status" (donut com legenda)
   - "Leads por Origem" (donut com legenda)
   - "Receita vs Potencial" (barras: Acumulada, Potencial, Ticket Médio)

8. WHEN o gráfico de evolução diária não tem dados, THE Frontend SHALL exibir mensagem "Sem dados para exibir." centralizada no canvas.

9. THE Frontend SHALL auto-atualizar o dashboard silenciosamente a cada 30 segundos sem exibir loading state, usando MutationObserver para parar o timer quando o container sair do DOM.

---

### Requisito 12: Módulo de Custos

**User Story:** Como gestor, quero registrar e acompanhar os custos do evento para calcular o resultado financeiro real.

#### Critérios de Aceitação

1. THE Custo SHALL ter os seguintes campos obrigatórios: `descricao` (string), `categoria` (string livre), `valor` (Decimal 10,2), `data_custo` (Date).
2. THE Custo SHALL ter os seguintes campos opcionais: `comprovante_url` (string), `observacoes` (string), `criado_por` (FK usuario).
3. WHEN um usuário autenticado envia `POST /api/custos`, THE Sistema SHALL criar o custo com `criado_por` do usuário autenticado e retornar HTTP 201.
4. WHEN um usuário autenticado envia `GET /api/custos`, THE Sistema SHALL retornar lista paginada com parâmetros `page` (padrão 1) e `page_size` (padrão 20, máx. 200).
5. WHEN um usuário autenticado envia `GET /api/custos/resumo`, THE Sistema SHALL retornar `{"total_geral": float, "por_categoria": {categoria: float}}` com a soma de valores agrupada por categoria.
6. WHEN um usuário autenticado envia `PATCH /api/custos/{id}`, THE Sistema SHALL atualizar apenas os campos enviados e retornar o custo atualizado.
7. WHEN um admin envia `DELETE /api/custos/{id}`, THE Sistema SHALL remover fisicamente o custo do banco e retornar HTTP 204.
8. WHEN um usuário `operacional` tenta deletar um custo, THE Sistema SHALL retornar HTTP 403.
9. WHEN o custo não existe, THE Sistema SHALL retornar HTTP 404 com `detail: "Custo não encontrado"`.
10. THE Frontend SHALL exibir cards de resumo financeiro no topo da página: um card "Total Geral" e um card por categoria com o total de cada uma.
11. THE Frontend SHALL exibir tabela de custos com colunas: Descrição, Categoria, Valor, Data, Ações (Editar, Excluir).
12. WHEN o usuário clica em "Excluir", THE Frontend SHALL exibir confirmação nativa (`confirm()`) antes de prosseguir.
13. THE Frontend SHALL auto-atualizar custos e resumo silenciosamente a cada 30 segundos.

---

### Requisito 13: Configuração do Evento

**User Story:** Como administrador, quero configurar os parâmetros do evento e das integrações para personalizar o sistema sem alterar código.

#### Critérios de Aceitação

1. THE Sistema SHALL manter um único registro de `Configuracao` no banco (singleton), criado automaticamente no Seed com `nome_evento = "Evolutions Brows"` e `capacidade_maxima = 100`.
2. THE Configuracao SHALL ter os campos: `nome_evento`, `data_evento` (Date), `capacidade_maxima` (Integer), `valor_ingresso` (Decimal 10,2), `stone_hmac_secret` (String), `allowed_origins` (String), `whatsapp_api_url` (String), `whatsapp_token` (String), `atualizado_em` (DateTime).
3. WHEN qualquer usuário autenticado acessa `GET /api/configuracao`, THE Sistema SHALL retornar os dados da configuração incluindo `vagas_disponiveis` calculado como `capacidade_maxima - count(leads com status pagamento_realizado)`.
4. WHEN um admin envia `PATCH /api/configuracao`, THE Sistema SHALL atualizar apenas os campos enviados e retornar a configuração atualizada com `vagas_disponiveis` recalculado.
5. WHEN um usuário `operacional` tenta atualizar a configuração, THE Sistema SHALL retornar HTTP 403.
6. WHEN a configuração não existe, THE Sistema SHALL retornar HTTP 404 em GET e PATCH.
7. THE ConfiguracaoResponse SHALL omitir os campos sensíveis `stone_hmac_secret` e `whatsapp_token` da resposta da API (não expostos ao frontend).
8. THE Frontend SHALL exibir o formulário de configuração dividido em duas seções: "Evento" (nome, data, capacidade, valor ingresso, vagas disponíveis readonly) e "Integrações" (Stone HMAC Secret, Allowed Origins, WhatsApp API URL, WhatsApp Token).
9. WHEN os campos de senha (Stone HMAC Secret, WhatsApp Token) estão vazios no submit, THE Frontend SHALL omiti-los do payload (não sobrescrever com string vazia).
10. WHERE o perfil do usuário logado é `operacional`, THE Frontend SHALL ocultar o item "Configuração" na sidebar e redirecionar para `#/dashboard` se tentar acessar `#/configuracao` diretamente.

---

### Requisito 14: Rate Limiting Distribuído

**User Story:** Como operador de infraestrutura, quero que o sistema limite requisições abusivas para proteger a API de ataques de força bruta e sobrecarga.

#### Critérios de Aceitação

1. THE Sistema SHALL usar slowapi com backend Redis para rate limiting distribuído e persistente entre reinicializações do container.
2. THE Sistema SHALL aplicar rate limit de 10 requisições/minuto por IP nos endpoints: `POST /api/auth/login` e `POST /api/leads` (landing page).
3. WHEN o limite é excedido, THE Sistema SHALL retornar HTTP 429 com resposta padrão do slowapi.
4. THE Sistema SHALL usar o IP remoto do cliente (`get_remote_address`) como chave de rate limiting.
5. WHEN o Redis está indisponível, THE Sistema SHALL degradar graciosamente (o rate limiting pode não funcionar, mas a API continua operacional).

---

### Requisito 15: Cache Redis do Dashboard

**User Story:** Como operador de infraestrutura, quero que o dashboard seja cacheado para reduzir carga no banco de dados em acessos frequentes.

#### Critérios de Aceitação

1. THE Sistema SHALL usar Redis como cache de respostas do endpoint `GET /api/dashboard`.
2. THE Sistema SHALL usar a chave de cache `dashboard:{data_inicio}:{data_fim}` para suportar cache por período filtrado.
3. THE Sistema SHALL configurar o TTL do cache via variável de ambiente `DASHBOARD_CACHE_TTL` (padrão 30 segundos).
4. WHEN o cache existe e é válido, THE Sistema SHALL retornar a resposta cacheada sem consultar o banco.
5. WHEN o cache não existe ou expirou, THE Sistema SHALL calcular os indicadores, armazenar no cache e retornar o resultado.
6. WHEN o Redis está indisponível, THE Sistema SHALL calcular o dashboard diretamente do banco sem retornar erro ao cliente.
7. THE Sistema SHALL serializar o cache como JSON usando `json.dumps(value, default=str)` para suportar tipos como Decimal e datetime.

---

### Requisito 16: Frontend SPA — Roteamento e Navegação

**User Story:** Como usuário do painel, quero navegar entre as seções do sistema de forma fluida sem recarregar a página.

#### Critérios de Aceitação

1. THE Frontend SHALL implementar um hash router baseado em `window.location.hash` com as rotas: `#/login`, `#/dashboard`, `#/leads`, `#/leads/{id}`, `#/usuarios`, `#/configuracao`, `#/custos`.
2. WHEN o hash é vazio ou não reconhecido, THE Frontend SHALL redirecionar para `#/dashboard` se autenticado, ou `#/login` se não autenticado.
3. THE Frontend SHALL implementar guard de autenticação: qualquer rota privada sem token válido redireciona para `#/login`.
4. THE Frontend SHALL implementar guard de perfil: rotas `#/usuarios` e `#/configuracao` redirecionam para `#/dashboard` se o perfil não for `admin`.
5. THE Frontend SHALL verificar a validade do token JWT localmente (decodificando o payload base64 e verificando o campo `exp`) sem requisição ao servidor.
6. THE Frontend SHALL armazenar o token JWT e os dados do usuário no `localStorage` com chaves `crm_jwt` e `crm_user`.
7. WHEN o servidor retorna HTTP 401, THE Frontend SHALL executar logout automático (limpar localStorage e redirecionar para `#/login`).
8. THE Frontend SHALL renderizar a sidebar com navegação filtrada por perfil: itens "Usuários" e "Configuração" visíveis apenas para `admin`.
9. THE Frontend SHALL destacar o item ativo na sidebar com classe CSS `active`, tratando `#/leads/{id}` como ativo no item `#/leads`.
10. THE Frontend SHALL exibir na sidebar: avatar com inicial do nome/email, nome do usuário, perfil ("Administrador" ou "Operacional"), e botão de logout.
11. WHEN o usuário clica em logout, THE Frontend SHALL limpar o localStorage, limpar o HTML da sidebar e redirecionar para `#/login`.

---

### Requisito 17: Auto-Refresh Silencioso

**User Story:** Como operador, quero que os dados do painel se atualizem automaticamente para sempre ver informações recentes sem precisar recarregar a página.

#### Critérios de Aceitação

1. THE Frontend SHALL implementar auto-refresh silencioso a cada 30 segundos nas páginas: Dashboard, Leads e Custos.
2. WHEN o auto-refresh é executado, THE Frontend SHALL buscar dados atualizados sem exibir loading state ou spinner.
3. WHEN ocorre erro durante o auto-refresh silencioso, THE Frontend SHALL suprimir o erro sem exibir toast ou mensagem ao usuário.
4. THE Frontend SHALL usar `MutationObserver` para detectar quando o container da página é removido do DOM e parar o timer de auto-refresh automaticamente, prevenindo memory leaks.
5. THE Frontend SHALL cancelar o timer anterior antes de iniciar um novo ao navegar para a mesma página.

---

### Requisito 18: Infraestrutura e Deploy

**User Story:** Como operador de infraestrutura, quero que o sistema seja facilmente implantável via Docker Compose com configuração mínima.

#### Critérios de Aceitação

1. THE Sistema SHALL ser composto por exatamente 4 serviços Docker: `api` (FastAPI), `frontend` (nginx), `db` (PostgreSQL 16 Alpine), `redis` (Redis 7 Alpine).
2. THE Serviço `db` SHALL usar healthcheck `pg_isready` com intervalo de 10s, timeout de 5s e 5 retentativas antes de considerar saudável.
3. THE Serviço `redis` SHALL usar healthcheck `redis-cli ping` com intervalo de 10s, timeout de 5s e 5 retentativas.
4. THE Serviço `api` SHALL aguardar os serviços `db` e `redis` estarem saudáveis (`condition: service_healthy`) antes de iniciar.
5. THE Serviço `redis` SHALL ser configurado com `maxmemory 128mb`, política `allkeys-lru` e persistência desabilitada (`--save ""`).
6. THE Serviço `frontend` SHALL expor a porta 80 e fazer proxy reverso das requisições `/api/` para o serviço `api:8000` via nginx.
7. THE Sistema SHALL executar migrations Alembic e seed automático no startup via `docker-entrypoint.sh` antes de iniciar o servidor uvicorn.
8. THE Sistema SHALL usar volume nomeado `postgres_data` para persistência dos dados do PostgreSQL.
9. THE Sistema SHALL carregar configurações via arquivo `.env` com suporte a todas as variáveis: `DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `WHATSAPP_API_URL`, `WHATSAPP_TOKEN`, `STONE_HMAC_SECRET`, `ALLOWED_ORIGINS`, `REDIS_URL`, `DASHBOARD_CACHE_TTL`.
10. THE Sistema SHALL configurar CORS via middleware FastAPI com origens configuráveis por `ALLOWED_ORIGINS` (lista separada por vírgula).
11. WHEN `DEBUG=true` não está definido, THE Sistema SHALL desabilitar `/docs`, `/redoc` e `/openapi.json` em produção.
12. THE Sistema SHALL expor `GET /health` como endpoint público retornando `{"status": "ok"}` para health checks externos.

---

### Requisito 19: Modelo de Dados e Persistência

**User Story:** Como desenvolvedor, quero que o esquema do banco de dados seja versionado e reproduzível para garantir consistência entre ambientes.

#### Critérios de Aceitação

1. THE Sistema SHALL usar Alembic para versionamento de migrations com revisão inicial `001_initial_schema`.
2. THE Banco SHALL conter as tabelas: `usuario`, `configuracao`, `lead`, `historico_lead`, `custo`.
3. THE Tabela `lead` SHALL ter constraints unique em `whatsapp` e `id_transacao_stone`.
4. THE Tabela `usuario` SHALL ter constraint unique em `email`.
5. THE Tabela `historico_lead` SHALL ter foreign keys para `lead.id` e `usuario.id` (nullable para registros do sistema/Stone).
6. THE Tabela `custo` SHALL ter foreign key para `usuario.id` (nullable).
7. THE Tabela `lead` SHALL ter foreign key para `usuario.id` no campo `criado_por` (nullable).
8. THE Sistema SHALL usar `Numeric(10, 2)` para todos os campos monetários (`valor_pago`, `valor_ingresso`, `valor` em custos).
9. THE Sistema SHALL usar SQLAlchemy ORM com `Base` declarativa e `get_db` como dependency injection via `yield`.

---

### Requisito 20: Segurança

**User Story:** Como responsável pela segurança, quero que o sistema implemente boas práticas de segurança para proteger dados dos clientes e integridade do sistema.

#### Critérios de Aceitação

1. THE Sistema SHALL usar bcrypt para hash de senhas com suporte a senhas legadas via `deprecated="auto"`.
2. THE Sistema SHALL implementar proteção contra timing attacks no login usando hash dummy quando o usuário não existe.
3. THE Sistema SHALL validar assinaturas HMAC usando `hmac.compare_digest` (comparação em tempo constante) para prevenir timing attacks no webhook.
4. THE Sistema SHALL nunca expor `senha_hash`, `stone_hmac_secret` ou `whatsapp_token` em respostas da API.
5. THE Sistema SHALL usar HTTPS em produção (responsabilidade do proxy/load balancer externo ao Docker Compose).
6. THE Sistema SHALL configurar CORS restritivo via `ALLOWED_ORIGINS`, não usando `*` por padrão.
7. THE Sistema SHALL usar `OAuth2PasswordBearer` com `tokenUrl="/api/auth/login"` para extração do token JWT.
8. THE Sistema SHALL verificar `usuario.ativo == True` em toda autenticação, bloqueando usuários desativados mesmo com token válido.
9. THE Sistema SHALL usar `ACCESS_TOKEN_EXPIRE_MINUTES` e `REFRESH_TOKEN_EXPIRE_DAYS` configuráveis para controle de expiração de tokens.
10. THE Frontend SHALL transmitir o token JWT exclusivamente via header `Authorization: Bearer`, nunca via query string ou cookie.

---

### Requisito 21: Tratamento de Erros e UX

**User Story:** Como usuário do painel, quero receber feedback claro sobre erros e ações para entender o que aconteceu e como proceder.

#### Critérios de Aceitação

1. THE Frontend SHALL exibir notificações toast para feedback de ações (sucesso em verde, erro em vermelho).
2. WHEN uma requisição retorna erro, THE Frontend SHALL extrair o campo `detail` do JSON de resposta para exibir mensagem de erro específica.
3. WHEN ocorre erro de rede (TypeError), THE Frontend SHALL exibir "Não foi possível conectar ao servidor. Verifique sua conexão."
4. THE Frontend SHALL exibir estado de loading (spinner) durante carregamento inicial de cada página.
5. WHEN um formulário está sendo submetido, THE Frontend SHALL desabilitar o botão de submit e alterar seu texto para "Salvando..." ou "Enviando..." para prevenir duplo envio.
6. WHEN a submissão é concluída (sucesso ou erro), THE Frontend SHALL reabilitar o botão de submit.
7. THE Frontend SHALL usar modais para formulários de criação/edição (leads, usuários, custos, notificação WhatsApp).
8. THE Frontend SHALL implementar validação inline com mensagens de erro abaixo dos campos obrigatórios antes de submeter ao servidor.
9. WHEN o servidor retorna HTTP 204 (No Content), THE Frontend SHALL tratar como sucesso sem tentar parsear JSON.
10. THE Frontend SHALL usar `window.confirm()` nativo para confirmações de ações destrutivas (excluir custo, desativar usuário).

---

### Requisito 22: Gráficos do Dashboard (Canvas API)

**User Story:** Como gestor, quero visualizar gráficos ricos e interativos no dashboard para interpretar os dados comerciais visualmente.

#### Critérios de Aceitação

1. THE Frontend SHALL renderizar todos os gráficos usando a Canvas API nativa do browser, sem dependências de bibliotecas de gráficos externas.
2. THE Gráfico de Evolução Diária SHALL suportar dois modos alternáveis via botão: barras (padrão) e linha.
3. WHEN o modo barras está ativo, THE Frontend SHALL renderizar barras com gradiente vertical (roxo escuro → roxo claro), topo arredondado, valor numérico acima de cada barra (se largura > 20px), e labels de data no eixo X (máximo 10 labels, com step calculado).
4. WHEN o modo linha está ativo, THE Frontend SHALL renderizar linha com área preenchida com gradiente de opacidade, pontos circulares brancos com borda roxa, e labels de data no eixo X (máximo 8 labels).
5. THE Gráficos de Status e Origem SHALL ser donuts com: fatias coloridas por status/origem, buraco central com total e label "total", legenda abaixo com cor, label, contagem e percentual.
6. THE Gráfico de Receita vs Potencial SHALL ser um gráfico de barras com 3 barras: "Acumulada" (verde), "Potencial" (roxo), "Ticket Médio" (amarelo), com valores formatados como "R{N}k" para valores ≥ 1000.
7. THE Frontend SHALL usar as seguintes cores fixas por status: captado=#3b82f6, aquecido=#f59e0b, morno=#8b5cf6, aguardando=#f97316, pago=#10b981, não_convertido=#ef4444, frio=#6b7280.
8. THE Frontend SHALL usar as seguintes cores fixas por origem: landing_page=#6366f1, manual=#10b981, stone=#f59e0b.
9. WHEN o usuário alterna o tipo de gráfico de evolução, THE Frontend SHALL re-renderizar usando os dados já carregados em memória (sem nova requisição).
10. THE Frontend SHALL ajustar a largura do canvas ao `offsetWidth` do container para responsividade.

---

### Requisito 23: Requisitos Não-Funcionais

**User Story:** Como responsável técnico, quero que o sistema atenda a padrões de qualidade, desempenho e manutenibilidade.

#### Critérios de Aceitação

1. THE API SHALL responder ao endpoint `/health` em menos de 100ms em condições normais de operação.
2. THE Sistema SHALL suportar pelo menos 50 usuários simultâneos sem degradação perceptível de performance.
3. THE Dashboard SHALL ser servido do cache Redis em menos de 10ms quando o cache está quente.
4. THE Sistema SHALL usar PostgreSQL 16 como banco de dados relacional com suporte a transações ACID.
5. THE Sistema SHALL usar Python 3.11+ com FastAPI e Pydantic v2 para validação de schemas.
6. THE Frontend SHALL ser compilado com TypeScript (strict mode) e bundled via Vite para produção.
7. THE Frontend SHALL ser servido como arquivos estáticos via nginx com proxy reverso para `/api/`.
8. THE Sistema SHALL logar warnings quando Redis está indisponível, sem propagar exceções para o cliente.
9. THE Sistema SHALL usar `restart: unless-stopped` em todos os serviços Docker para recuperação automática de falhas.
10. THE Sistema SHALL usar imagens Alpine para minimizar o tamanho dos containers (`postgres:16-alpine`, `redis:7-alpine`).
11. THE API SHALL usar `redirect_slashes=False` para evitar redirecionamentos automáticos de trailing slash.
12. THE Sistema SHALL implementar o padrão de dependency injection do FastAPI para acesso ao banco de dados (`Depends(get_db)`) e autenticação (`Depends(get_current_user)`).
