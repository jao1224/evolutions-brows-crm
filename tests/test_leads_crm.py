"""
test_leads_crm.py — Testes do CRM autenticado: listagem, filtros,
paginação, atualização com histórico e exportação CSV.
"""
import pytest
from datetime import datetime
from app.models.lead import Lead, HistoricoLead


def make_lead(db, whatsapp, status="lead_captado", origem="landing_page", cidade=None):
    lead = Lead(
        nome="Lead Teste",
        whatsapp=whatsapp,
        email=f"{whatsapp}@test.com",
        cidade=cidade,
        origem=origem,
        status=status,
        data_entrada=datetime.utcnow(),
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return lead


# ---------------------------------------------------------------------------
# Cadastro manual (autenticado)
# ---------------------------------------------------------------------------

class TestLeadManual:

    def test_cria_lead_manual_retorna_201(self, client, admin_headers):
        resp = client.post("/api/leads/manual", json={
            "nome": "Pedro Manual", "whatsapp": "11900001001", "email": "pedro@test.com",
        }, headers=admin_headers)
        assert resp.status_code == 201

    def test_origem_e_manual(self, client, admin_headers):
        resp = client.post("/api/leads/manual", json={
            "nome": "Pedro", "whatsapp": "11900001002", "email": "pedro2@test.com",
        }, headers=admin_headers)
        assert resp.json()["origem"] == "manual"

    def test_criado_por_e_o_usuario_autenticado(self, client, admin_headers, admin_user):
        resp = client.post("/api/leads/manual", json={
            "nome": "Pedro", "whatsapp": "11900001003", "email": "pedro3@test.com",
        }, headers=admin_headers)
        assert resp.json()["criado_por"] == admin_user.id

    def test_status_customizado_aceito(self, client, admin_headers):
        resp = client.post("/api/leads/manual", json={
            "nome": "Pedro", "whatsapp": "11900001004", "email": "pedro4@test.com",
            "status": "lead_aquecido",
        }, headers=admin_headers)
        assert resp.json()["status"] == "lead_aquecido"

    def test_sem_autenticacao_retorna_401(self, client):
        resp = client.post("/api/leads/manual", json={
            "nome": "Pedro", "whatsapp": "11900001005", "email": "pedro5@test.com",
        })
        assert resp.status_code == 401

    def test_operacional_pode_criar_manual(self, client, op_headers):
        resp = client.post("/api/leads/manual", json={
            "nome": "Pedro Op", "whatsapp": "11900001006", "email": "pedro6@test.com",
        }, headers=op_headers)
        assert resp.status_code == 201


# ---------------------------------------------------------------------------
# Listagem e filtros
# ---------------------------------------------------------------------------

class TestLeadListagem:

    def test_lista_vazia_retorna_200(self, client, admin_headers):
        resp = client.get("/api/leads", headers=admin_headers)
        assert resp.status_code == 200
        assert resp.json()["total"] == 0
        assert resp.json()["items"] == []

    def test_lista_retorna_leads_criados(self, client, db, admin_headers):
        make_lead(db, "11900002001")
        make_lead(db, "11900002002")
        resp = client.get("/api/leads", headers=admin_headers)
        assert resp.json()["total"] == 2

    def test_filtro_por_status(self, client, db, admin_headers):
        make_lead(db, "11900002010", status="lead_captado")
        make_lead(db, "11900002011", status="pagamento_realizado")
        resp = client.get("/api/leads?status=lead_captado", headers=admin_headers)
        assert resp.json()["total"] == 1
        assert resp.json()["items"][0]["status"] == "lead_captado"

    def test_filtro_por_origem(self, client, db, admin_headers):
        make_lead(db, "11900002020", origem="landing_page")
        make_lead(db, "11900002021", origem="manual")
        resp = client.get("/api/leads?origem=manual", headers=admin_headers)
        assert resp.json()["total"] == 1

    def test_filtro_por_cidade(self, client, db, admin_headers):
        make_lead(db, "11900002030", cidade="São Paulo")
        make_lead(db, "11900002031", cidade="Rio de Janeiro")
        resp = client.get("/api/leads?cidade=São Paulo", headers=admin_headers)
        assert resp.json()["total"] == 1

    def test_paginacao_page_size(self, client, db, admin_headers):
        for i in range(5):
            make_lead(db, f"1190000300{i}")
        resp = client.get("/api/leads?page=1&page_size=2", headers=admin_headers)
        assert len(resp.json()["items"]) == 2
        assert resp.json()["total"] == 5

    def test_paginacao_segunda_pagina(self, client, db, admin_headers):
        for i in range(5):
            make_lead(db, f"1190000310{i}")
        resp = client.get("/api/leads?page=2&page_size=2", headers=admin_headers)
        assert len(resp.json()["items"]) == 2

    def test_sem_autenticacao_retorna_401(self, client):
        resp = client.get("/api/leads")
        assert resp.status_code == 401


# ---------------------------------------------------------------------------
# Busca por ID
# ---------------------------------------------------------------------------

class TestLeadPorId:

    def test_busca_lead_existente(self, client, db, admin_headers):
        lead = make_lead(db, "11900004001")
        resp = client.get(f"/api/leads/{lead.id}", headers=admin_headers)
        assert resp.status_code == 200
        assert resp.json()["id"] == lead.id

    def test_lead_inexistente_retorna_404(self, client, admin_headers):
        resp = client.get("/api/leads/99999", headers=admin_headers)
        assert resp.status_code == 404

    def test_dados_corretos_na_resposta(self, client, db, admin_headers):
        lead = make_lead(db, "11900004002", cidade="Curitiba")
        resp = client.get(f"/api/leads/{lead.id}", headers=admin_headers)
        assert resp.json()["whatsapp"] == "11900004002"
        assert resp.json()["cidade"] == "Curitiba"


# ---------------------------------------------------------------------------
# Atualização com histórico
# ---------------------------------------------------------------------------

class TestLeadAtualizacao:

    def test_patch_atualiza_status(self, client, db, admin_headers):
        lead = make_lead(db, "11900005001", status="lead_captado")
        resp = client.patch(f"/api/leads/{lead.id}", json={"status": "lead_aquecido"}, headers=admin_headers)
        assert resp.status_code == 200
        assert resp.json()["status"] == "lead_aquecido"

    def test_mudanca_de_status_gera_historico(self, client, db, admin_headers):
        lead = make_lead(db, "11900005002", status="lead_captado")
        client.patch(f"/api/leads/{lead.id}", json={"status": "lead_aquecido"}, headers=admin_headers)
        historico = db.query(HistoricoLead).filter(HistoricoLead.lead_id == lead.id).all()
        assert len(historico) == 1
        assert historico[0].status_anterior == "lead_captado"
        assert historico[0].status_novo == "lead_aquecido"

    def test_historico_registra_usuario(self, client, db, admin_headers, admin_user):
        lead = make_lead(db, "11900005003", status="lead_captado")
        client.patch(f"/api/leads/{lead.id}", json={"status": "lead_morno"}, headers=admin_headers)
        historico = db.query(HistoricoLead).filter(HistoricoLead.lead_id == lead.id).first()
        assert historico.alterado_por == admin_user.id

    def test_mesmo_status_nao_gera_historico(self, client, db, admin_headers):
        lead = make_lead(db, "11900005004", status="lead_captado")
        client.patch(f"/api/leads/{lead.id}", json={"status": "lead_captado"}, headers=admin_headers)
        count = db.query(HistoricoLead).filter(HistoricoLead.lead_id == lead.id).count()
        assert count == 0

    def test_patch_lead_inexistente_retorna_404(self, client, admin_headers):
        resp = client.patch("/api/leads/99999", json={"status": "lead_aquecido"}, headers=admin_headers)
        assert resp.status_code == 404

    def test_multiplas_mudancas_geram_multiplos_historicos(self, client, db, admin_headers):
        lead = make_lead(db, "11900005005", status="lead_captado")
        client.patch(f"/api/leads/{lead.id}", json={"status": "lead_aquecido"}, headers=admin_headers)
        client.patch(f"/api/leads/{lead.id}", json={"status": "aguardando_pagamento"}, headers=admin_headers)
        count = db.query(HistoricoLead).filter(HistoricoLead.lead_id == lead.id).count()
        assert count == 2


# ---------------------------------------------------------------------------
# Histórico de status
# ---------------------------------------------------------------------------

class TestLeadHistorico:

    def test_historico_vazio_retorna_lista_vazia(self, client, db, admin_headers):
        lead = make_lead(db, "11900006001")
        resp = client.get(f"/api/leads/{lead.id}/historico", headers=admin_headers)
        assert resp.status_code == 200
        assert resp.json() == []

    def test_historico_em_ordem_cronologica(self, client, db, admin_headers):
        lead = make_lead(db, "11900006002", status="lead_captado")
        client.patch(f"/api/leads/{lead.id}", json={"status": "lead_aquecido"}, headers=admin_headers)
        client.patch(f"/api/leads/{lead.id}", json={"status": "aguardando_pagamento"}, headers=admin_headers)
        resp = client.get(f"/api/leads/{lead.id}/historico", headers=admin_headers)
        items = resp.json()
        assert len(items) == 2
        assert items[0]["status_novo"] == "lead_aquecido"
        assert items[1]["status_novo"] == "aguardando_pagamento"

    def test_historico_lead_inexistente_retorna_404(self, client, admin_headers):
        resp = client.get("/api/leads/99999/historico", headers=admin_headers)
        assert resp.status_code == 404


# ---------------------------------------------------------------------------
# Exportação CSV
# ---------------------------------------------------------------------------

class TestLeadExportCSV:

    def test_export_retorna_200(self, client, db, admin_headers):
        make_lead(db, "11900007001")
        resp = client.get("/api/leads/export", headers=admin_headers)
        assert resp.status_code == 200

    def test_content_type_e_csv(self, client, db, admin_headers):
        make_lead(db, "11900007002")
        resp = client.get("/api/leads/export", headers=admin_headers)
        assert "text/csv" in resp.headers["content-type"]

    def test_csv_contem_cabecalho(self, client, db, admin_headers):
        make_lead(db, "11900007003")
        resp = client.get("/api/leads/export", headers=admin_headers)
        primeira_linha = resp.text.split("\n")[0]
        assert "nome" in primeira_linha
        assert "whatsapp" in primeira_linha
        assert "status" in primeira_linha
        assert "origem" in primeira_linha

    def test_csv_contem_dados_do_lead(self, client, db, admin_headers):
        make_lead(db, "11900007004")
        resp = client.get("/api/leads/export", headers=admin_headers)
        assert "11900007004" in resp.text

    def test_export_sem_autenticacao_retorna_401(self, client):
        resp = client.get("/api/leads/export")
        assert resp.status_code == 401

    def test_export_filtrado_por_status(self, client, db, admin_headers):
        make_lead(db, "11900007010", status="lead_captado")
        make_lead(db, "11900007011", status="pagamento_realizado")
        resp = client.get("/api/leads/export?status=lead_captado", headers=admin_headers)
        assert "11900007010" in resp.text
        assert "11900007011" not in resp.text
