from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models.custo import Custo
from app.models.usuario import Usuario
from app.schemas.custo import CustoCreate, CustoListResponse, CustoResponse, CustoUpdate

router = APIRouter()


# POST / — criar custo (autenticado)
@router.post("", response_model=CustoResponse, status_code=201)
def criar_custo(
    payload: CustoCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    custo = Custo(
        descricao=payload.descricao,
        categoria=payload.categoria,
        valor=payload.valor,
        data_custo=payload.data_custo,
        comprovante_url=payload.comprovante_url,
        observacoes=payload.observacoes,
        criado_por=current_user.id,
    )
    db.add(custo)
    db.commit()
    db.refresh(custo)
    return custo


# GET /resumo — resumo por categoria (ANTES de /{id})
@router.get("/resumo")
def resumo_custos(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
) -> Dict:
    total_geral = db.query(func.sum(Custo.valor)).scalar() or 0.0

    rows = db.query(Custo.categoria, func.sum(Custo.valor)).group_by(Custo.categoria).all()
    por_categoria = {categoria: float(total) for categoria, total in rows}

    return {"total_geral": float(total_geral), "por_categoria": por_categoria}


# GET / — listar custos paginado (autenticado)
@router.get("", response_model=CustoListResponse)
def listar_custos(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    query = db.query(Custo)
    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return CustoListResponse(items=items, total=total, page=page, page_size=page_size)


# PATCH /{id} — atualizar custo (autenticado)
@router.patch("/{id}", response_model=CustoResponse)
def atualizar_custo(
    id: int,
    payload: CustoUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    custo = db.query(Custo).filter(Custo.id == id).first()
    if not custo:
        raise HTTPException(status_code=404, detail="Custo não encontrado")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(custo, field, value)

    db.commit()
    db.refresh(custo)
    return custo


# DELETE /{id} — remover custo (admin)
@router.delete("/{id}", status_code=204)
def deletar_custo(
    id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_admin),
):
    custo = db.query(Custo).filter(Custo.id == id).first()
    if not custo:
        raise HTTPException(status_code=404, detail="Custo não encontrado")

    db.delete(custo)
    db.commit()


