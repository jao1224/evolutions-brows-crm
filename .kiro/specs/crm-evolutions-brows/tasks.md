# Plano de Implementação: CRM Evolutions Brows

## Overview

Implementação em Python/FastAPI com PostgreSQL, organizada em 6 fases incrementais. Cada fase entrega valor funcional completo antes de avançar para a próxima. A linguagem de implementação é **Python**.

## Tasks

- [ ] 1. Fase 1 — Fundação: estrutura do projeto, banco e autenticação
  - [x] 1.1 Criar estrutura de diretórios e arquivos base do projeto
    - Criar `app/main.py`, `app/database.py`, `app/config.py`
    - Criar diretórios `app/routes/`, `app/services/`, `app/models/`, `app/schemas/`
    - Criar `requirements.txt` com dependências: `fastapi`, `uvicorn`, `sqlalchemy`, `alembic`, `psycopg2-binary`, `python-jose[cryptography]`, `passlib[bcrypt]`, `slowapi`, `httpx`, `python-dotenv`
    - Criar `docker-compose.yml` com serviço PostgreSQL conforme design
    - Criar `.env.example` com todas as variáveis de ambiente documentadas
    - _Requirements: 13.2, 13.5_

  - [x] 1.2 Implementar modelos SQLAlchemy e configurar Alembic com PostgreSQL
    - Configurar `app/database.py` com `create_engine` apontando para `DATABASE_URL` (PostgreSQL via Docker)
    - Garantir que o banco PostgreSQL está rodando via `docker compose up -d db` antes de aplicar migrações
    - Criar `app/models/usuario.py` com modelo `Usuario` (id, nome, email, senha_hash, perfil, ativo, criado_em)
    - Criar `app/models/configuracao.py` com modelo `Configuracao`
    - Criar `app/models/lead.py` com modelo `Lead` e `HistoricoLead` (incluindo constraints UNIQUE em whatsapp e id_transacao_stone — suportados nativamente pelo PostgreSQL)
    - Criar `app/models/custo.py` com modelo `Custo`
    - Criar enums `StatusLead`, `OrigemLead`, `PerfilUsuario` em `app/models/enums.py` usando `sqlalchemy.Enum` mapeado para tipos nativos do PostgreSQL
    - Inicializar Alembic com `alembic init alembic`, configurar `sqlalchemy.url` para apontar ao PostgreSQL e criar primeira migration com todos os modelos
    - Aplicar migration com `alembic upgrade head` e criar seed inicial do registro `Configuracao` único
    - _Requirements: 8.1, 8.3_

  - [x] 1.3 Implementar autenticação JWT e gestão de usuários
    - Criar `app/schemas/usuario.py` com `UsuarioCreate`, `UsuarioUpdate`, `UsuarioResponse`
    - Criar `app/routes/auth.py` com `POST /api/auth/login` e `GET /api/auth/me`
    - Criar `app/routes/usuarios.py` com `POST`, `GET`, `PATCH /api/usuarios/{id}`, `DELETE /api/usuarios/{id}`
    - Implementar dependências `get_current_user` e `require_admin` em `app/dependencies.py`
    - Configurar `CORSMiddleware` com `ALLOWED_ORIGINS` e `slowapi` rate limiting
    - Registrar rotas em `app/main.py` e expor `/docs`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 13.1, 13.2, 13.3, 13.5_

  - [ ]* 1.4 Escrever testes unitários de autenticação e usuários
    - Criar `tests/conftest.py` com fixtures `db`, `client`, `admin_headers`, `auth_headers`
    - Testar login válido retorna JWT, login inválido retorna 401, token expirado retorna 401
    - Testar `GET /api/auth/me` retorna dados sem `senha_hash`
    - Testar criação de usuário por admin, rejeição por operacional (403), soft delete
    - _Requirements: 6.1, 6.3, 6.4, 6.5, 7.4, 7.5_

  - [ ]* 1.5 Escrever property test — Property 9: Senhas nunca expostas e sempre hasheadas
    - **Property 9: Senhas nunca expostas e sempre hasheadas com bcrypt**
    - **Validates: Requirements 6.5, 6.6**

  - [ ]* 1.6 Escrever property test — Property 10: JWT válido autentica o usuário correto
    - **Property 10: JWT válido autentica o usuário correto**
    - **Validates: Requirements 6.1, 6.2, 6.3**

  - [ ]* 1.7 Escrever property test — Property 11: Controle de acesso por perfil
    - **Property 11: Controle de acesso por perfil**
    - **Validates: Requirements 7.5, 13.3**

  - [ ]* 1.8 Escrever property test — Property 12: Soft delete preserva registro
    - **Property 12: Soft delete preserva registro**
    - **Validates: Requirements 7.4**

  - [x] 1.9 Implementar `POST /api/leads` (landing page) e `GET /api/configuracao` + `PATCH /api/configuracao`
    - Criar `app/schemas/lead.py` com `LeadCreate`, `LeadResponse`
    - Criar `app/routes/leads.py` com `POST /api/leads` (público, rate limited)
    - Criar `app/schemas/configuracao.py` com `ConfiguracaoResponse`, `ConfiguracaoUpdate`
    - Criar `app/routes/configuracao.py` com `GET /api/configuracao` e `PATCH /api/configuracao` (admin)
    - Calcular `vagas_disponiveis` em runtime no endpoint de configuração
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 8.1, 8.2, 8.3, 8.4_

  - [ ]* 1.10 Escrever testes unitários de criação de lead via landing page
    - Testar criação retorna 201 com status `lead_captado` e origem `landing_page`
    - Testar whatsapp duplicado retorna 409
    - Testar payload sem `nome` ou `whatsapp` retorna 422
    - _Requirements: 1.1, 1.3, 1.4, 1.5_

  - [ ]* 1.11 Escrever property test — Property 1: Criação de lead via landing page preserva campos
    - **Property 1: Criação de lead via landing page preserva campos**
    - **Validates: Requirements 1.1, 1.2**

  - [ ]* 1.12 Escrever property test — Property 2: Whatsapp duplicado é rejeitado
    - **Property 2: Whatsapp duplicado é rejeitado**
    - **Validates: Requirements 1.4**

  - [ ]* 1.13 Escrever property test — Property 3: Validação de campos obrigatórios
    - **Property 3: Validação de campos obrigatórios**
    - **Validates: Requirements 1.5, 2.3**

  - [ ]* 1.14 Escrever property test — Property 13: vagas_disponiveis é sempre consistente
    - **Property 13: vagas_disponiveis é sempre consistente**
    - **Validates: Requirements 8.3**

- [ ] 2. Checkpoint — Fase 1 completa
  - Garantir que todos os testes passam, banco sobe via `docker compose up -d db`, migrações aplicam com `alembic upgrade head`, e a API responde em `/docs`. Perguntar ao usuário se há dúvidas antes de continuar.

- [ ] 3. Fase 2 — CRM Operacional: listagem, filtros, histórico, cadastro manual, exportação CSV
  - [x] 3.1 Implementar `POST /api/leads/manual` (cadastro manual autenticado)
    - Adicionar `LeadManualCreate` ao schema com campo `status` opcional (padrão `lead_captado`)
    - Criar rota `POST /api/leads/manual` autenticada com `criado_por` referenciando usuário autenticado
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.2 Implementar `GET /api/leads` com filtros e paginação, e `GET /api/leads/{id}`
    - Adicionar parâmetros de query: `status`, `origem`, `cidade`, `data_inicio`, `data_fim`, `page`, `page_size`
    - Retornar resposta paginada com `items`, `total`, `page`, `page_size`
    - Implementar `GET /api/leads/{id}` com 404 para id inexistente
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 3.3 Implementar `PATCH /api/leads/{id}` com geração de histórico
    - Criar `LeadUpdate` schema com campos opcionais
    - Implementar lógica de criação de `HistoricoLead` quando `status` muda
    - Registrar `status_anterior`, `status_novo`, `alterado_por`, `data_alteracao`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 3.4 Implementar `GET /api/leads/{id}/historico`
    - Retornar registros `HistoricoLead` em ordem cronológica crescente
    - _Requirements: 4.3_

  - [x] 3.5 Implementar `GET /api/leads/export` (exportação CSV)
    - Gerar CSV com todos os campos obrigatórios do Requisito 5.3
    - Suportar filtro por `status`
    - Retornar com `Content-Type: text/csv` e `Content-Disposition` com nome descritivo
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [ ]* 3.6 Escrever testes unitários de CRM operacional
    - Testar filtros individuais e combinados em `GET /api/leads`
    - Testar paginação com diferentes `page_size`
    - Testar `PATCH` gera histórico, `GET /historico` retorna em ordem
    - Testar CSV com campos corretos e `Content-Type`
    - _Requirements: 3.1–3.7, 4.1–4.5, 5.1–5.4_

  - [ ]* 3.7 Escrever property test — Property 4: Filtros de listagem são exclusivos
    - **Property 4: Filtros de listagem são exclusivos**
    - **Validates: Requirements 3.2, 3.3, 3.4, 3.5**

  - [ ]* 3.8 Escrever property test — Property 5: Paginação respeita page_size
    - **Property 5: Paginação respeita page_size**
    - **Validates: Requirements 3.1**

  - [ ]* 3.9 Escrever property test — Property 6: Round-trip de lead por ID
    - **Property 6: Round-trip de lead por ID**
    - **Validates: Requirements 3.6, 3.7**

  - [ ]* 3.10 Escrever property test — Property 7: Mudança de status gera histórico completo e imutável
    - **Property 7: Mudança de status gera histórico completo e imutável**
    - **Validates: Requirements 4.2, 4.3, 4.5**

  - [ ]* 3.11 Escrever property test — Property 8: CSV contém todos os campos obrigatórios
    - **Property 8: CSV contém todos os campos obrigatórios**
    - **Validates: Requirements 5.1, 5.3**

- [ ] 4. Checkpoint — Fase 2 completa
  - Garantir que todos os testes passam e o CRM operacional está funcional. Perguntar ao usuário se há dúvidas antes de continuar.

- [ ] 5. Fase 3 — Stone: webhook com validação HMAC e atualização automática de status
  - [x] 5.1 Implementar validação HMAC e serviço Stone
    - Criar `app/services/stone.py` com `validar_assinatura_stone(payload_bytes, signature_header, secret) -> bool` usando `hmac.compare_digest`
    - Implementar `processar_pagamento(payload, db)`: localizar lead por email/whatsapp, atualizar status para `pagamento_realizado`, registrar `valor_pago`, `data_pagamento`, `id_transacao_stone`
    - Criar `HistoricoLead` com `alterado_por=None` e `alterado_por_label='stone'`
    - Implementar lógica de criação de lead com `origem=stone`, `status=aguardando_pagamento` quando não encontrado
    - Garantir idempotência verificando `id_transacao_stone` antes de processar
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_

  - [x] 5.2 Criar rota `POST /api/webhook/stone`
    - Criar `app/routes/webhook.py` com leitura do body raw para validação HMAC
    - Retornar HTTP 401 para assinatura inválida, HTTP 200 para sucesso
    - _Requirements: 9.1, 9.2, 9.6_

  - [ ]* 5.3 Escrever testes unitários do webhook Stone
    - Testar assinatura inválida retorna 401 sem modificar banco
    - Testar pagamento válido atualiza lead existente e cria histórico com label 'stone'
    - Testar pagamento válido sem lead cria novo com origem `stone`
    - Testar reenvio do mesmo payload não duplica registros
    - _Requirements: 9.1–9.6_

  - [ ]* 5.4 Escrever property test — Property 14: Webhook Stone rejeita assinatura inválida
    - **Property 14: Webhook Stone rejeita assinatura inválida**
    - **Validates: Requirements 9.1, 9.2**

  - [ ]* 5.5 Escrever property test — Property 15: Webhook Stone é idempotente
    - **Property 15: Webhook Stone é idempotente**
    - **Validates: Requirements 9.3, 9.6**

  - [ ]* 5.6 Escrever property test — Property 16: Webhook Stone cria lead quando não encontrado
    - **Property 16: Webhook Stone cria lead quando não encontrado**
    - **Validates: Requirements 9.5**

- [ ] 6. Checkpoint — Fase 3 completa
  - Garantir que todos os testes passam e o webhook Stone está funcional. Perguntar ao usuário se há dúvidas antes de continuar.

- [ ] 7. Fase 4 — Notificações: integração WhatsApp via disparo manual
  - [x] 7.1 Implementar serviço de notificação WhatsApp
    - Criar `app/services/notificacao.py` com `substituir_variaveis(mensagem: str, variaveis: dict) -> str`
    - Implementar `enviar_mensagem(whatsapp: str, mensagem: str) -> bool` usando `httpx` com `WHATSAPP_API_URL` e `WHATSAPP_TOKEN`
    - Tratar `httpx.HTTPError` com log de erro e retorno `False`
    - _Requirements: 10.1, 10.3, 10.5_

  - [x] 7.2 Criar rota `POST /api/leads/{id}/notificar`
    - Criar schema `NotificarRequest` com campo `mensagem`
    - Implementar rota autenticada que busca lead (404 se não encontrado), substitui `{nome}` e chama `enviar_mensagem`
    - Retornar HTTP 200 em sucesso, HTTP 502 se serviço WhatsApp falhar
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

  - [ ]* 7.3 Escrever testes unitários de notificação
    - Testar substituição de variáveis `{nome}` no texto da mensagem
    - Testar rota retorna 404 para lead inexistente
    - Testar rota retorna 502 quando serviço WhatsApp falha (mock httpx)
    - _Requirements: 10.3, 10.4, 10.5_

  - [ ]* 7.4 Escrever property test — Property 17: Substituição de variáveis na notificação WhatsApp
    - **Property 17: Substituição de variáveis na notificação WhatsApp**
    - **Validates: Requirements 10.5**

- [ ] 8. Checkpoint — Fase 4 completa
  - Garantir que todos os testes passam. Perguntar ao usuário se há dúvidas antes de continuar.

- [ ] 9. Fase 5 — Dashboard: endpoint de indicadores completo
  - [x] 9.1 Implementar `GET /api/dashboard` com todos os indicadores
    - Criar `app/schemas/dashboard.py` com `DashboardResponse` contendo todos os campos do Requisito 11.1
    - Criar `app/routes/dashboard.py` com rota autenticada
    - Calcular: `total_leads`, `leads_por_status`, `leads_por_origem`, `receita_acumulada`, `receita_potencial`, `total_pagamentos_pendentes`, `ticket_medio`, `taxa_conversao`, `percentual_ocupacao`, `evolucao_diaria_30d`, `tempo_medio_conversao`
    - Suportar filtros `data_inicio` e `data_fim` para todos os indicadores
    - _Requirements: 11.1, 11.2, 11.3_

  - [ ]* 9.2 Escrever testes unitários do dashboard
    - Testar cada indicador individualmente com dados controlados
    - Testar filtro por intervalo de datas
    - Testar dashboard com base vazia (zeros, sem divisão por zero)
    - _Requirements: 11.1, 11.2, 11.3_

  - [ ]* 9.3 Escrever property test — Property 18: Indicadores do dashboard são matematicamente corretos
    - **Property 18: Indicadores do dashboard são matematicamente corretos**
    - **Validates: Requirements 11.1, 11.3**

  - [ ]* 9.4 Escrever property test — Property 20: Rate limiting nas rotas públicas
    - **Property 20: Rate limiting nas rotas públicas**
    - **Validates: Requirements 13.1**

- [ ] 10. Checkpoint — Fase 5 completa
  - Garantir que todos os testes passam e o dashboard retorna todos os indicadores corretamente. Perguntar ao usuário se há dúvidas antes de continuar.

- [ ] 11. Fase 6 — Custos: módulo de lançamento e resumo financeiro
  - [x] 11.1 Implementar CRUD de custos
    - Criar `app/schemas/custo.py` com `CustoCreate`, `CustoUpdate`, `CustoResponse`
    - Criar `app/routes/custos.py` com:
      - `POST /api/custos` (autenticado, registra `criado_por`)
      - `GET /api/custos` (autenticado, paginado)
      - `PATCH /api/custos/{id}` (autenticado, 404 se não encontrado)
      - `DELETE /api/custos/{id}` (admin, 404 se não encontrado)
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.6_

  - [x] 11.2 Implementar `GET /api/custos/resumo`
    - Calcular total geral e subtotais agrupados por `categoria`
    - Retornar `{"total_geral": float, "por_categoria": {"categoria": float, ...}}`
    - _Requirements: 12.5_

  - [ ]* 11.3 Escrever testes unitários de custos
    - Testar criação, listagem paginada, atualização e deleção (admin)
    - Testar deleção por operacional retorna 403
    - Testar 404 para id inexistente em PATCH e DELETE
    - _Requirements: 12.1–12.6_

  - [ ]* 11.4 Escrever property test — Property 19: Resumo de custos é matematicamente correto
    - **Property 19: Resumo de custos é matematicamente correto**
    - **Validates: Requirements 12.5**

- [ ] 12. Checkpoint final — Todas as fases completas
  - Garantir que todos os testes passam com cobertura ≥ 85% geral. Executar `pytest tests/ --cov=app --cov-report=term-missing`. Perguntar ao usuário se há ajustes finais antes de encerrar.

## Notes

- Tarefas marcadas com `*` são opcionais e podem ser puladas para um MVP mais rápido
- Cada tarefa referencia os requisitos correspondentes para rastreabilidade
- Checkpoints garantem validação incremental a cada fase
- Property tests usam `hypothesis` com mínimo de 100 exemplos por propriedade
- Cada property test deve incluir o comentário `# Feature: crm-evolutions-brows, Property N: <texto>`
- Não há disparo automático de WhatsApp — apenas via `POST /api/leads/{id}/notificar`
- `vagas_disponiveis` é sempre calculado em runtime, nunca armazenado
- `HISTORICO_LEAD.alterado_por` é nullable para suportar integração Stone
