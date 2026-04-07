from sqlalchemy.orm import Session
from passlib.context import CryptContext
from app.models.configuracao import Configuracao
from app.models.usuario import Usuario

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def seed_configuracao(db: Session) -> Configuracao:
    """Cria o registro Configuracao inicial se não existir."""
    config = db.query(Configuracao).first()
    if config is None:
        config = Configuracao(
            nome_evento="Evolutions Brows",
            capacidade_maxima=100,
        )
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


def seed_admin(db: Session) -> Usuario:
    """Cria o usuário admin inicial se não existir."""
    admin = db.query(Usuario).filter(Usuario.email == "admin@evolutions.com").first()
    if admin is None:
        admin = Usuario(
            nome="Admin",
            email="admin@evolutions.com",
            senha_hash=pwd_context.hash("admin123"),
            perfil="admin",
            ativo=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        print("Usuário admin criado: admin@evolutions.com / admin123")
    return admin
