import csv
import io
from datetime import date, datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.limiter import limiter
from app.models.lead import HistoricoLead, Lead, now_brt
from app.models.usuario import Usuario
from app.schemas.lead import (
    HistoricoLeadResponse,
    LeadCreate,
    LeadListResponse,
    LeadManualCreate,
    LeadResponse,
    LeadUpdate,
    NotificarRequest,
)
from app.services.notificacao import enviar_mensagem, substituir_variaveis

router = APIRouter()


# 1. POST / — landing page (público, rate limited)
@router.post("", response_model=LeadResponse, status_code=201)
@limiter.limit("10/minute")
def criar_lead_landing_page(request: Request, payload: LeadCreate, db: Session = Depends(get_db)):
    lead = Lead(
        nome=payload.nome,
        whatsapp=payload.whatsapp,
        email=payload.email,
        cidade=payload.cidade,
        estado=payload.estado,
        origem="landing_page",
        status="lead_captado",
        utm_source=payload.utm_source,
        utm_medium=payload.utm_medium,
        utm_campaign=payload.utm_campaign,
    )
    db.add(lead)
    try:
        db.commit()
        db.refresh(lead)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Whatsapp já cadastrado")
    return lead


# 2. POST /manual — cadastro manual autenticado
@router.post("/manual", response_model=LeadResponse, status_code=201)
def criar_lead_manual(
    payload: LeadManualCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    lead = Lead(
        nome=payload.nome,
        whatsapp=payload.whatsapp,
        email=payload.email,
        cidade=payload.cidade,
        estado=payload.estado,
        origem="manual",
        status=payload.status.value,
        utm_source=payload.utm_source,
        utm_medium=payload.utm_medium,
        utm_campaign=payload.utm_campaign,
        criado_por=current_user.id,
    )
    db.add(lead)
    try:
        db.commit()
        db.refresh(lead)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Whatsapp já cadastrado")
    return lead


# 3. GET /export — exportação CSV (ANTES de /{id})
@router.get("/export")
def exportar_leads_csv(
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    query = db.query(Lead)
    if status:
        query = query.filter(Lead.status == status)
    leads = query.all()

    fields = [
        "id", "nome", "whatsapp", "email", "cidade", "estado",
        "origem", "status", "valor_pago", "data_entrada", "data_pagamento",
        "utm_source", "utm_medium", "utm_campaign",
    ]

    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for lead in leads:
        writer.writerow({
            "id": lead.id,
            "nome": lead.nome,
            "whatsapp": lead.whatsapp,
            "email": lead.email or "",
            "cidade": lead.cidade or "",
            "estado": lead.estado or "",
            "origem": lead.origem,
            "status": lead.status,
            "valor_pago": str(lead.valor_pago) if lead.valor_pago is not None else "",
            "data_entrada": lead.data_entrada.isoformat() if lead.data_entrada else "",
            "data_pagamento": lead.data_pagamento.isoformat() if lead.data_pagamento else "",
            "utm_source": lead.utm_source or "",
            "utm_medium": lead.utm_medium or "",
            "utm_campaign": lead.utm_campaign or "",
        })

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="leads_export.csv"'},
    )


# 3b. POST /{id}/notificar — envio de mensagem WhatsApp
@router.post("/{id}/notificar")
def notificar_lead(
    id: int,
    payload: NotificarRequest,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    lead = db.query(Lead).filter(Lead.id == id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead não encontrado")

    mensagem_final = substituir_variaveis(payload.mensagem, {"nome": lead.nome})
    sucesso = enviar_mensagem(lead.whatsapp, mensagem_final)

    if sucesso:
        return {"status": "enviado"}
    raise HTTPException(status_code=502, detail="Falha ao enviar mensagem WhatsApp")


# 4. GET / — listagem com filtros e paginação
@router.get("", response_model=LeadListResponse)
def listar_leads(
    status: Optional[str] = Query(None),
    origem: Optional[str] = Query(None),
    cidade: Optional[str] = Query(None),
    nome: Optional[str] = Query(None),
    data_inicio: Optional[date] = Query(None),
    data_fim: Optional[date] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    query = db.query(Lead)
    if status:
        query = query.filter(Lead.status == status)
    if origem:
        query = query.filter(Lead.origem == origem)
    if cidade:
        query = query.filter(Lead.cidade == cidade)
    if nome:
        query = query.filter(Lead.nome.ilike(f"%{nome}%"))
    if data_inicio:
        query = query.filter(Lead.data_entrada >= datetime.combine(data_inicio, datetime.min.time()))
    if data_fim:
        query = query.filter(Lead.data_entrada <= datetime.combine(data_fim, datetime.max.time()))

    total = query.count()
    items = query.order_by(Lead.data_entrada.desc()).offset((page - 1) * page_size).limit(page_size).all()

    return LeadListResponse(items=items, total=total, page=page, page_size=page_size)


# 5. GET /{id} — busca por ID
@router.get("/{id}", response_model=LeadResponse)
def buscar_lead(
    id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    lead = db.query(Lead).filter(Lead.id == id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead não encontrado")
    return lead


# 6. PATCH /{id} — atualização com histórico
@router.patch("/{id}", response_model=LeadResponse)
def atualizar_lead(
    id: int,
    payload: LeadUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    lead = db.query(Lead).filter(Lead.id == id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead não encontrado")

    update_data = payload.model_dump(exclude_unset=True)

    if "status" in update_data and update_data["status"] is not None:
        novo_status = update_data["status"].value if hasattr(update_data["status"], "value") else update_data["status"]
        if lead.status != novo_status:
            historico = HistoricoLead(
                lead_id=lead.id,
                status_anterior=lead.status,
                status_novo=novo_status,
                alterado_por=current_user.id,
                alterado_por_label=current_user.nome,
                data_alteracao=now_brt(),
            )
            db.add(historico)
        update_data["status"] = novo_status

    for field, value in update_data.items():
        setattr(lead, field, value)

    db.commit()
    db.refresh(lead)
    return lead


# 7. GET /{id}/historico — histórico de status
@router.get("/{id}/historico", response_model=List[HistoricoLeadResponse])
def historico_lead(
    id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    lead = db.query(Lead).filter(Lead.id == id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead não encontrado")

    historico = (
        db.query(HistoricoLead)
        .filter(HistoricoLead.lead_id == id)
        .order_by(HistoricoLead.data_alteracao.asc())
        .all()
    )
    return historico


