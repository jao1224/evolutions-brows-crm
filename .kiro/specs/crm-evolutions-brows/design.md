# Design Técnico — CRM Evolutions Brows

## Overview

O CRM Evolutions Brows é uma API REST construída com FastAPI e PostgreSQL, voltada para gestão comercial de eventos. O sistema centraliza:

- Captação de leads via landing page (pública) e cadastro manual (autenticado)
- Integração com a processadora Stone via webhook HMAC
- Notificações WhatsApp sob demanda, disparadas manualmente pela equipe via API
- Painel administrativo com indicadores em tempo real
- Controle de custos do evento
- Exportação de dados em CSV

O backend é stateless (JWT), com deploy em Railway ou Render, banco PostgreSQL rodando via Docker localmente e Alembic para migrações.

---

## Architecture

```mermaid
graph TD
    LP[Landing Page] -->|POST /api/leads| API
    PAINEL[Painel Comercial] -->|Rotas autenticadas| API
    STONE[Stone Webhook] -->|POST /api/webhook/stone| API

    subgraph API [FastAPI Backend]
        ROUTES[Routes Layer]
        SERVICES[Services Layer]
        MODELS[ORM Models]
    end

    API -->|SQLAlchemy| DB[(PostgreSQL)]
    API -->|HTTP| WHATSAPP[Z-API / Evolution API]
    API -->|JWT| AUTH[Auth Middleware]
```

### Fluxo de Requisição

```mermaid
sequenceDiagram
    participant C as Cliente
    participant R as Router
    participant S as Service
    participant DB as PostgreSQL

    C->>R: POST /api/leads
    R->>S: criar_lead(payload)
    S->>DB: INSERT lead
    S-->>R: lead criado
    R-->>C: HTTP 201 + Lead
```

### Decisões de Arquitetura

- **Separação em camadas**: routes → services → models. As rotas apenas validam entrada e delegam para services; services contêm a lógica de negócio.
- **Async opcional**: FastAPI suporta async, mas dado o uso de SQLAlchemy síncrono (padrão), as rotas serão síncronas para simplicidade. Pode ser migrado para async + asyncpg futuramente.
- **Notificações manuais via API**: O disparo de WhatsApp ocorre exclusivamente via `POST /api/leads/{id}/notificar`, acionado pela equipe. Não há disparo automático em nenhum evento do sistema.
- **Webhook Stone idempotente**: O sistema verifica `id_transacao_stone` antes de processar para evitar duplicatas.

---

## Components and Interfaces

### Rotas (Routes Layer)

| Módulo | Prefixo | Responsabilidade |
|---|---|---|
| `auth.py` | `/api/auth` | Login, refresh, /me |
| `leads.py` | `/api/leads` | CRUD leads, histórico, export, notificar |
| `usuarios.py` | `/api/usuarios` | Gestão de usuários (admin) |
| `configuracao.py` | `/api/configuracao` | Parâmetros do evento |
| `webhook.py` | `/api/webhook` | Recepção Stone |
| `dashboard.py` | `/api/dashboard` | Indicadores calculados |
| `custos.py` | `/api/custos` | Controle de despesas |

### Services Layer

- **`services/notificacao.py`**: Abstrai chamadas ao Z-API / Evolution API. Expõe `enviar_mensagem(whatsapp: str, mensagem: str) -> bool`. Substitui variáveis como `{nome}` antes do envio.
- **`services/stone.py`**: Valida assinatura HMAC, interpreta payload Stone, localiza ou cria lead, dispara notificação.
- **`services/auth.py`** (inline em routes): Geração e validação de JWT com `python-jose`.

### Dependências FastAPI

```python
# Injeção de dependência para usuário autenticado
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> Usuario

# Verificação de perfil admin
def require_admin(current_user: Usuario = Depends(get_current_user)) -> Usuario
```

### Middleware

- **CORS**: `CORSMiddleware` com `allow_origins` lido de variável de ambiente `ALLOWED_ORIGINS`.
- **Rate Limiting**: `slowapi` com limite de 10 req/min por IP nas rotas públicas.

---

## Data Models

### Diagrama ER

```mermaid
erDiagram
    USUARIO {
        int id PK
        string nome
        string email UK
        string senha_hash
        string perfil
        bool ativo
        datetime criado_em
    }

    CONFIGURACAO {
        int id PK
        string nome_evento
        date data_evento
        int capacidade_maxima
        float valor_ingresso
        string whatsapp_zapi_token
        string zapi_instance_id
        string stone_hmac_secret
        string allowed_origins
        datetime atualizado_em
    }

    LEAD {
        int id PK
        string nome
        string whatsapp UK
        string email
        string cidade
        string estado
        string origem
        string status
        float valor_pago
        datetime data_entrada
        datetime data_pagamento
        string id_transacao_stone
        string utm_source
        string utm_medium
        string utm_campaign
        int criado_por FK
        datetime atualizado_em
    }

    HISTORICO_LEAD {
        int id PK
        int lead_id FK
        string status_anterior
        string status_novo
        int alterado_por FK
        string alterado_por_label
        datetime data_alteracao
    }

    CUSTO {
        int id PK
        string descricao
        string categoria
        float valor
        date data_custo
        string comprovante_url
        int criado_por FK
        datetime criado_em
    }

    USUARIO ||--o{ LEAD : "criado_por"
    USUARIO ||--o{ HISTORICO_LEAD : "alterado_por"
    USUARIO ||--o{ CUSTO : "criado_por"
    LEAD ||--o{ HISTORICO_LEAD : "lead_id"
```

### Enums

```python
class StatusLead(str, Enum):
    lead_captado = "lead_captado"
    lead_aquecido = "lead_aquecido"
    lead_morno = "lead_morno"
    aguardando_pagamento = "aguardando_pagamento"
    pagamento_realizado = "pagamento_realizado"
    nao_convertido = "nao_convertido"
    lead_frio = "lead_frio"

class OrigemLead(str, Enum):
    landing_page = "landing_page"
    manual = "manual"
    stone = "stone"

class PerfilUsuario(str, Enum):
    admin = "admin"
    operacional = "operacional"
```

### Notas de Modelagem

- `HISTORICO_LEAD.alterado_por` é nullable para suportar a integração Stone (sem usuário humano). O campo `alterado_por_label` armazena `"stone"` nesses casos.
- `CONFIGURACAO` tem sempre exatamente 1 registro (seed na inicialização). O endpoint PATCH atualiza esse registro único.
- `vagas_disponiveis` é calculado em runtime (não armazenado): `capacidade_maxima - COUNT(leads WHERE status = 'pagamento_realizado')`.
- `LEAD.whatsapp` tem constraint UNIQUE no banco.
- `LEAD.id_transacao_stone` tem constraint UNIQUE para garantir idempotência do webhook.

### Schemas Pydantic (exemplos principais)

```python
# schemas/lead.py
class LeadCreate(BaseModel):
    nome: str
    whatsapp: str
    email: Optional[str]
    cidade: Optional[str]
    estado: Optional[str]
    utm_source: Optional[str]
    utm_medium: Optional[str]
    utm_campaign: Optional[str]

class LeadManualCreate(LeadCreate):
    status: StatusLead = StatusLead.lead_captado

class LeadUpdate(BaseModel):
    nome: Optional[str]
    status: Optional[StatusLead]
    email: Optional[str]
    cidade: Optional[str]
    estado: Optional[str]

class LeadResponse(BaseModel):
    id: int
    nome: str
    whatsapp: str
    status: StatusLead
    origem: OrigemLead
    data_entrada: datetime
    # ... demais campos
    class Config:
        from_attributes = True
```

---


## Fluxo do Webhook Stone

```mermaid
sequenceDiagram
    participant Stone as Stone Pagamentos
    participant API as FastAPI
    participant DB as PostgreSQL

    Stone->>API: POST /api/webhook/stone\n(payload + header X-Stone-Signature)
    API->>API: Validar HMAC(payload, secret)
    alt Assinatura inválida
        API-->>Stone: HTTP 401
    else Assinatura válida
        API->>DB: SELECT lead WHERE email=? OR whatsapp=?
        alt Lead encontrado
            API->>DB: UPDATE lead SET status=pagamento_realizado,\nvalor_pago, data_pagamento, id_transacao_stone
            API->>DB: INSERT historico_lead (alterado_por_label='stone')
            API-->>Stone: HTTP 200
        else Lead não encontrado
            API->>DB: INSERT lead (origem=stone, status=aguardando_pagamento)
            API-->>Stone: HTTP 200
        end
    end
```

### Validação HMAC

```python
import hmac, hashlib

def validar_assinatura_stone(payload_bytes: bytes, signature_header: str, secret: str) -> bool:
    expected = hmac.new(secret.encode(), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)
```

- O `secret` é lido de `Configuracao.stone_hmac_secret` (banco) ou variável de ambiente `STONE_HMAC_SECRET`.
- `hmac.compare_digest` previne timing attacks.
- Idempotência garantida pela constraint `UNIQUE` em `LEAD.id_transacao_stone` — reprocessar o mesmo evento não duplica registros.

---

## Fluxo de Autenticação JWT

```mermaid
sequenceDiagram
    participant C as Cliente
    participant API as FastAPI
    participant DB as PostgreSQL

    C->>API: POST /api/auth/login {email, senha}
    API->>DB: SELECT usuario WHERE email=?
    API->>API: bcrypt.verify(senha, senha_hash)
    alt Credenciais válidas
        API-->>C: {access_token, refresh_token, token_type}
    else Credenciais inválidas
        API-->>C: HTTP 401
    end

    C->>API: GET /api/leads (Authorization: Bearer <token>)
    API->>API: jwt.decode(token, SECRET_KEY)
    alt Token válido
        API->>DB: SELECT usuario WHERE id=sub
        API-->>C: Resposta da rota
    else Token inválido/expirado
        API-->>C: HTTP 401
    end
```

### Configuração JWT

```python
# config.py
SECRET_KEY: str          # variável de ambiente JWT_SECRET_KEY
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60
REFRESH_TOKEN_EXPIRE_DAYS = 7
```

### Dependências de Autenticação

```python
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> Usuario:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int = payload.get("sub")
    except JWTError:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado")
    user = db.query(Usuario).filter(Usuario.id == user_id, Usuario.ativo == True).first()
    if not user:
        raise HTTPException(status_code=401, detail="Usuário não encontrado")
    return user

def require_admin(current_user: Usuario = Depends(get_current_user)) -> Usuario:
    if current_user.perfil != PerfilUsuario.admin:
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores")
    return current_user
```

---

## Configuração Docker

O banco PostgreSQL roda localmente via Docker. O arquivo `docker-compose.yml` na raiz do projeto gerencia o serviço.

```yaml
# docker-compose.yml
version: "3.9"

services:
  db:
    image: postgres:16-alpine
    container_name: crm_evolutions_db
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-crm_user}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-crm_pass}
      POSTGRES_DB: ${POSTGRES_DB:-crm_evolutions}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-crm_user}"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

### Variáveis de Ambiente (`.env`)

```env
# Banco
DATABASE_URL=postgresql://crm_user:crm_pass@localhost:5432/crm_evolutions
POSTGRES_USER=crm_user
POSTGRES_PASSWORD=crm_pass
POSTGRES_DB=crm_evolutions

# Auth
JWT_SECRET_KEY=troque-por-valor-seguro-em-producao
JWT_ALGORITHM=HS256

# WhatsApp (Z-API ou Evolution API)
WHATSAPP_API_URL=https://api.z-api.io/instances/{instance_id}/token/{token}/send-text
WHATSAPP_TOKEN=

# Stone
STONE_HMAC_SECRET=

# CORS
ALLOWED_ORIGINS=http://localhost:3000,https://evolutions-brows.com.br
```

### Comandos de Desenvolvimento

```bash
# Subir banco
docker compose up -d db

# Aplicar migrações
alembic upgrade head

# Rodar API
uvicorn app.main:app --reload

# Parar banco
docker compose down
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Criação de lead via landing page preserva campos

*For any* payload válido enviado a `POST /api/leads`, o lead criado deve ter `status = lead_captado`, `origem = landing_page`, e os campos `utm_source`, `utm_medium`, `utm_campaign` devem ser iguais aos valores enviados no payload.

**Validates: Requirements 1.1, 1.2**

---

### Property 2: Whatsapp duplicado é rejeitado

*For any* whatsapp já presente na base de dados, uma tentativa de criar um novo lead com o mesmo número deve retornar HTTP 409 e não inserir nenhum registro adicional.

**Validates: Requirements 1.4**

---

### Property 3: Validação de campos obrigatórios

*For any* payload sem `nome` ou sem `whatsapp`, as rotas `POST /api/leads` e `POST /api/leads/manual` devem retornar HTTP 422 e não criar nenhum lead.

**Validates: Requirements 1.5, 2.3**

---

### Property 4: Filtros de listagem são exclusivos

*For any* combinação de filtros (`status`, `origem`, `cidade`, `data_inicio`, `data_fim`) aplicados a `GET /api/leads`, todos os leads retornados devem satisfazer simultaneamente todos os filtros informados, e nenhum lead que não satisfaça os filtros deve aparecer no resultado.

**Validates: Requirements 3.2, 3.3, 3.4, 3.5**

---

### Property 5: Paginação respeita page_size

*For any* valor de `page_size` e qualquer estado da base, o número de itens retornados em `GET /api/leads` deve ser menor ou igual a `page_size`.

**Validates: Requirements 3.1**

---

### Property 6: Round-trip de lead por ID

*For any* lead criado na base, buscar esse lead por `GET /api/leads/{id}` deve retornar um objeto com os mesmos campos persistidos. Para qualquer `id` inexistente, deve retornar HTTP 404.

**Validates: Requirements 3.6, 3.7**

---

### Property 7: Mudança de status gera histórico completo e imutável

*For any* sequência de N mudanças de status em um lead, o endpoint `GET /api/leads/{id}/historico` deve retornar exatamente N registros em ordem cronológica crescente, cada um com `status_anterior`, `status_novo`, `alterado_por` e `data_alteracao` corretos. Registros anteriores não devem ser alterados por mudanças subsequentes.

**Validates: Requirements 4.2, 4.3, 4.5**

---

### Property 8: CSV contém todos os campos obrigatórios

*For any* estado da base, o CSV gerado por `GET /api/leads/export` deve conter exatamente os campos: `id`, `nome`, `whatsapp`, `email`, `cidade`, `estado`, `origem`, `status`, `valor_pago`, `data_entrada`, `data_pagamento`, `utm_source`, `utm_medium`, `utm_campaign`. Nenhum lead presente na base (respeitando filtros) deve estar ausente do CSV.

**Validates: Requirements 5.1, 5.3**

---

### Property 9: Senhas nunca expostas e sempre hasheadas com bcrypt

*For any* usuário criado ou retornado pela API, o campo `senha_hash` nunca deve aparecer em respostas JSON, e o hash armazenado deve ser verificável via `bcrypt.checkpw` com a senha original — nunca igual ao texto plano.

**Validates: Requirements 6.5, 6.6**

---

### Property 10: JWT válido autentica o usuário correto

*For any* usuário ativo, fazer login e usar o `access_token` retornado em `GET /api/auth/me` deve retornar exatamente os dados daquele usuário. Um token com `sub` de usuário inexistente ou inativo deve retornar HTTP 401.

**Validates: Requirements 6.1, 6.2, 6.3**

---

### Property 11: Controle de acesso por perfil

*For any* usuário com perfil `operacional`, requisições de criação, atualização ou exclusão de usuários (`POST/PATCH/DELETE /api/usuarios`) devem retornar HTTP 403. *For any* rota privada acessada sem header `Authorization`, deve retornar HTTP 401.

**Validates: Requirements 7.5, 13.3**

---

### Property 12: Soft delete preserva registro

*For any* usuário deletado via `DELETE /api/usuarios/{id}`, o registro deve permanecer no banco com `ativo = false`, e o usuário não deve conseguir autenticar-se.

**Validates: Requirements 7.4**

---

### Property 13: vagas_disponiveis é sempre consistente

*For any* estado da base, `vagas_disponiveis` retornado em `GET /api/configuracao` deve ser igual a `capacidade_maxima - COUNT(leads WHERE status = 'pagamento_realizado')`.

**Validates: Requirements 8.3**

---

### Property 14: Webhook Stone rejeita assinatura inválida

*For any* payload enviado a `POST /api/webhook/stone` com assinatura HMAC incorreta ou ausente, o sistema deve retornar HTTP 401 sem modificar nenhum dado na base.

**Validates: Requirements 9.1, 9.2**

---

### Property 15: Webhook Stone é idempotente

*For any* pagamento Stone válido processado com sucesso, reenviar o mesmo payload (mesmo `id_transacao_stone`) não deve criar duplicatas nem alterar o estado já persistido.

**Validates: Requirements 9.3, 9.6**

---

### Property 16: Webhook Stone cria lead quando não encontrado

*For any* pagamento Stone válido cujo `email` ou `whatsapp` não corresponda a nenhum lead existente, deve ser criado um lead com `origem = stone` e `status = aguardando_pagamento`.

**Validates: Requirements 9.5**

---

### Property 17: Substituição de variáveis na notificação WhatsApp

*For any* lead com nome não vazio e mensagem contendo `{nome}`, o texto enviado ao serviço de WhatsApp deve conter o nome real do lead no lugar de `{nome}`.

**Validates: Requirements 10.5**

---

### Property 18: Indicadores do dashboard são matematicamente corretos

*For any* estado da base, os indicadores retornados por `GET /api/dashboard` devem satisfazer: `receita_acumulada = SUM(valor_pago WHERE status='pagamento_realizado')`, `taxa_conversao = COUNT(pagamento_realizado) / COUNT(total) * 100`, `percentual_ocupacao = COUNT(pagamento_realizado) / capacidade_maxima * 100`, e `tempo_medio_conversao = AVG(data_pagamento - data_entrada) WHERE status='pagamento_realizado'`.

**Validates: Requirements 11.1, 11.3**

---

### Property 19: Resumo de custos é matematicamente correto

*For any* conjunto de custos na base, o total geral retornado por `GET /api/custos/resumo` deve ser igual à soma de todos os valores individuais, e cada subtotal por categoria deve ser igual à soma dos custos daquela categoria.

**Validates: Requirements 12.5**

---

### Property 20: Rate limiting nas rotas públicas

*For any* IP que envie mais de 10 requisições por minuto a `POST /api/leads` ou `POST /api/auth/login`, a partir da 11ª requisição o sistema deve retornar HTTP 429.

**Validates: Requirements 13.1**

---

## Error Handling

### Estratégia Geral

| Situação | HTTP Status | Comportamento |
|---|---|---|
| Payload inválido (Pydantic) | 422 | FastAPI retorna automaticamente detalhes dos campos |
| Recurso não encontrado | 404 | `raise HTTPException(status_code=404)` |
| Conflito (whatsapp duplicado) | 409 | Captura `IntegrityError` do SQLAlchemy |
| Credenciais inválidas | 401 | Mensagem genérica (não revela se email existe) |
| Token inválido/expirado | 401 | `JWTError` capturado na dependência |
| Acesso negado (perfil) | 403 | `require_admin` dependency |
| Erro no serviço WhatsApp | 502 | Log do erro + retorno descritivo |
| Assinatura HMAC inválida | 401 | Sem processamento adicional |
| Rate limit excedido | 429 | `slowapi` retorna automaticamente |

### Tratamento de Erros no Webhook Stone

```python
@router.post("/webhook/stone")
async def webhook_stone(request: Request, db: Session = Depends(get_db)):
    body = await request.body()
    signature = request.headers.get("X-Stone-Signature", "")
    config = db.query(Configuracao).first()
    
    if not validar_assinatura_stone(body, signature, config.stone_hmac_secret):
        raise HTTPException(status_code=401, detail="Assinatura inválida")
    
    payload = json.loads(body)
    # Idempotência: verificar id_transacao_stone antes de processar
    id_transacao = payload.get("id")
    if db.query(Lead).filter(Lead.id_transacao_stone == id_transacao).first():
        return {"status": "already_processed"}
    
    return await stone_service.processar_pagamento(payload, db)
```

### Tratamento de Erros na Notificação WhatsApp

```python
async def enviar_mensagem(whatsapp: str, mensagem: str) -> bool:
    try:
        response = httpx.post(WHATSAPP_API_URL, json={"phone": whatsapp, "message": mensagem})
        response.raise_for_status()
        return True
    except httpx.HTTPError as e:
        logger.error(f"Erro ao enviar WhatsApp para {whatsapp}: {e}")
        return False
```

A rota `POST /api/leads/{id}/notificar` verifica o retorno e lança `HTTPException(502)` se `False`.

---

## Testing Strategy

### Abordagem Dual

O projeto utiliza dois tipos complementares de teste:

- **Testes unitários/de integração**: verificam exemplos concretos, casos de borda e contratos de API
- **Testes baseados em propriedades (PBT)**: verificam invariantes universais com entradas geradas aleatoriamente

### Stack de Testes

| Ferramenta | Propósito |
|---|---|
| `pytest` | Runner principal |
| `httpx` + `TestClient` | Testes de integração das rotas FastAPI |
| `hypothesis` | Property-based testing (PBT) |
| `factory_boy` | Geração de fixtures de modelos |
| `pytest-cov` | Cobertura de código |

### Configuração do Banco de Testes

```python
# conftest.py
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.database import Base, get_db
from app.main import app

SQLALCHEMY_TEST_URL = "postgresql://crm_user:crm_pass@localhost:5432/crm_evolutions_test"

@pytest.fixture(scope="function")
def db():
    engine = create_engine(SQLALCHEMY_TEST_URL)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    yield session
    session.close()
    Base.metadata.drop_all(engine)

@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as c:
        yield c
```

### Testes Unitários — Exemplos e Casos de Borda

```python
# tests/test_leads.py

def test_criar_lead_landing_page_retorna_201(client):
    resp = client.post("/api/leads", json={"nome": "Ana", "whatsapp": "11999990001"})
    assert resp.status_code == 201
    assert resp.json()["status"] == "lead_captado"
    assert resp.json()["origem"] == "landing_page"

def test_whatsapp_duplicado_retorna_409(client):
    payload = {"nome": "Ana", "whatsapp": "11999990001"}
    client.post("/api/leads", json=payload)
    resp = client.post("/api/leads", json=payload)
    assert resp.status_code == 409

def test_payload_sem_nome_retorna_422(client):
    resp = client.post("/api/leads", json={"whatsapp": "11999990001"})
    assert resp.status_code == 422

def test_webhook_stone_assinatura_invalida_retorna_401(client):
    resp = client.post("/api/webhook/stone",
        content=b'{"id":"tx1"}',
        headers={"X-Stone-Signature": "invalida"})
    assert resp.status_code == 401

def test_csv_export_content_type(client, auth_headers):
    resp = client.get("/api/leads/export", headers=auth_headers)
    assert resp.headers["content-type"].startswith("text/csv")
    assert "Content-Disposition" in resp.headers

def test_rota_privada_sem_token_retorna_401(client):
    resp = client.get("/api/leads")
    assert resp.status_code == 401
```

### Testes Baseados em Propriedades (Hypothesis)

Cada teste de propriedade deve rodar no mínimo 100 iterações (padrão do Hypothesis). Cada teste referencia a propriedade do design com o formato:

`# Feature: crm-evolutions-brows, Property N: <texto da propriedade>`

```python
# tests/test_properties.py
from hypothesis import given, settings
from hypothesis import strategies as st

# Feature: crm-evolutions-brows, Property 1: Criação de lead via landing page preserva campos
@given(
    nome=st.text(min_size=1, max_size=100),
    whatsapp=st.from_regex(r"[1-9][0-9]{10}", fullmatch=True),
    utm_source=st.one_of(st.none(), st.text(max_size=50)),
    utm_medium=st.one_of(st.none(), st.text(max_size=50)),
    utm_campaign=st.one_of(st.none(), st.text(max_size=50)),
)
@settings(max_examples=100)
def test_lead_landing_page_preserva_campos(client, nome, whatsapp, utm_source, utm_medium, utm_campaign):
    payload = {"nome": nome, "whatsapp": whatsapp,
               "utm_source": utm_source, "utm_medium": utm_medium, "utm_campaign": utm_campaign}
    resp = client.post("/api/leads", json={k: v for k, v in payload.items() if v is not None})
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "lead_captado"
    assert data["origem"] == "landing_page"
    if utm_source: assert data["utm_source"] == utm_source


# Feature: crm-evolutions-brows, Property 4: Filtros de listagem são exclusivos
@given(status=st.sampled_from(["lead_captado", "lead_aquecido", "pagamento_realizado"]))
@settings(max_examples=100)
def test_filtro_status_exclusivo(client, auth_headers, status):
    resp = client.get(f"/api/leads?status={status}", headers=auth_headers)
    assert resp.status_code == 200
    for lead in resp.json()["items"]:
        assert lead["status"] == status


# Feature: crm-evolutions-brows, Property 5: Paginação respeita page_size
@given(page_size=st.integers(min_value=1, max_value=100))
@settings(max_examples=100)
def test_paginacao_respeita_page_size(client, auth_headers, page_size):
    resp = client.get(f"/api/leads?page=1&page_size={page_size}", headers=auth_headers)
    assert resp.status_code == 200
    assert len(resp.json()["items"]) <= page_size


# Feature: crm-evolutions-brows, Property 7: Mudança de status gera histórico completo e imutável
@given(statuses=st.lists(
    st.sampled_from(["lead_aquecido", "lead_morno", "aguardando_pagamento"]),
    min_size=2, max_size=5, unique=True
))
@settings(max_examples=100)
def test_historico_completo_e_ordenado(client, auth_headers, lead_factory, statuses):
    lead = lead_factory()
    for status in statuses:
        client.patch(f"/api/leads/{lead['id']}", json={"status": status}, headers=auth_headers)
    resp = client.get(f"/api/leads/{lead['id']}/historico", headers=auth_headers)
    historico = resp.json()
    assert len(historico) == len(statuses)
    datas = [h["data_alteracao"] for h in historico]
    assert datas == sorted(datas)


# Feature: crm-evolutions-brows, Property 9: Senhas nunca expostas e sempre hasheadas com bcrypt
@given(senha=st.text(min_size=8, max_size=64))
@settings(max_examples=100)
def test_senha_nunca_exposta_e_hasheada(client, admin_headers, senha):
    resp = client.post("/api/usuarios",
        json={"nome": "Teste", "email": f"u{senha[:4]}@test.com", "senha": senha, "perfil": "operacional"},
        headers=admin_headers)
    assert resp.status_code == 201
    assert "senha_hash" not in resp.json()
    assert "senha" not in resp.json()
    # Verificar hash via bcrypt
    import bcrypt
    from app.models import Usuario
    # (em teste de integração, verificar diretamente no banco)


# Feature: crm-evolutions-brows, Property 13: vagas_disponiveis é sempre consistente
@given(n_pagamentos=st.integers(min_value=0, max_value=10))
@settings(max_examples=50)
def test_vagas_disponiveis_consistente(client, auth_headers, admin_headers, lead_factory, n_pagamentos):
    for _ in range(n_pagamentos):
        lead = lead_factory()
        client.patch(f"/api/leads/{lead['id']}",
            json={"status": "pagamento_realizado"}, headers=auth_headers)
    config = client.get("/api/configuracao", headers=auth_headers).json()
    capacidade = config["capacidade_maxima"]
    vagas = config["vagas_disponiveis"]
    assert vagas == capacidade - n_pagamentos


# Feature: crm-evolutions-brows, Property 17: Substituição de variáveis na notificação WhatsApp
@given(nome=st.text(min_size=1, max_size=50, alphabet=st.characters(whitelist_categories=("Lu", "Ll", "Nd"))))
@settings(max_examples=100)
def test_substituicao_variavel_nome(nome):
    from app.services.notificacao import substituir_variaveis
    mensagem = "Olá {nome}, seu ingresso está confirmado!"
    resultado = substituir_variaveis(mensagem, {"nome": nome})
    assert "{nome}" not in resultado
    assert nome in resultado


# Feature: crm-evolutions-brows, Property 18: Indicadores do dashboard são matematicamente corretos
@given(n_convertidos=st.integers(min_value=0, max_value=20))
@settings(max_examples=50)
def test_dashboard_receita_acumulada(client, auth_headers, lead_factory, n_convertidos):
    valor = 150.0
    for _ in range(n_convertidos):
        lead = lead_factory()
        client.patch(f"/api/leads/{lead['id']}",
            json={"status": "pagamento_realizado", "valor_pago": valor}, headers=auth_headers)
    dash = client.get("/api/dashboard", headers=auth_headers).json()
    assert abs(dash["receita_acumulada"] - (n_convertidos * valor)) < 0.01


# Feature: crm-evolutions-brows, Property 19: Resumo de custos é matematicamente correto
@given(custos=st.lists(
    st.fixed_dictionaries({"descricao": st.just("item"), "categoria": st.sampled_from(["marketing", "logistica"]), "valor": st.floats(min_value=0.01, max_value=10000.0)}),
    min_size=1, max_size=20
))
@settings(max_examples=100)
def test_resumo_custos_matematicamente_correto(client, auth_headers, custos):
    for c in custos:
        client.post("/api/custos", json={**c, "data_custo": "2024-01-01"}, headers=auth_headers)
    resumo = client.get("/api/custos/resumo", headers=auth_headers).json()
    total_esperado = sum(c["valor"] for c in custos)
    assert abs(resumo["total_geral"] - total_esperado) < 0.01
    for cat, subtotal in resumo["por_categoria"].items():
        esperado = sum(c["valor"] for c in custos if c["categoria"] == cat)
        assert abs(subtotal - esperado) < 0.01
```

### Cobertura Esperada

| Camada | Meta |
|---|---|
| Services | ≥ 90% |
| Routes | ≥ 85% |
| Models/Schemas | ≥ 80% |
| Geral | ≥ 85% |

### Executar Testes

```bash
# Testes unitários e de integração
pytest tests/ -v

# Apenas property-based tests
pytest tests/test_properties.py -v

# Com cobertura
pytest tests/ --cov=app --cov-report=html

# Single run (sem watch)
pytest tests/ --tb=short -q
```
