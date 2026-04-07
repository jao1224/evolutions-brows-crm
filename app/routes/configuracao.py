from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models.configuracao import Configuracao
from app.models.lead import Lead
from app.models.enums import StatusLead
from app.schemas.configuracao import ConfiguracaoResponse, ConfiguracaoUpdate

router = APIRouter()


def _vagas_disponiveis(db: Session, config: Configuracao) -> int:
    if config.capacidade_maxima is None:
        return 0
    pagos = db.query(Lead).filter(Lead.status == StatusLead.pagamento_realizado).count()
    return config.capacidade_maxima - pagos


@router.get("", response_model=ConfiguracaoResponse)
def get_configuracao(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    config = db.query(Configuracao).first()
    if not config:
        raise HTTPException(status_code=404, detail="Configuração não encontrada")
    vagas = _vagas_disponiveis(db, config)
    return ConfiguracaoResponse.model_validate({**config.__dict__, "vagas_disponiveis": vagas})


@router.patch("", response_model=ConfiguracaoResponse)
def update_configuracao(
    payload: ConfiguracaoUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_admin),
):
    config = db.query(Configuracao).first()
    if not config:
        raise HTTPException(status_code=404, detail="Configuração não encontrada")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(config, field, value)

    db.commit()
    db.refresh(config)

    vagas = _vagas_disponiveis(db, config)
    return ConfiguracaoResponse.model_validate({**config.__dict__, "vagas_disponiveis": vagas})


