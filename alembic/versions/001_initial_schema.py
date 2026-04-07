"""initial schema

Revision ID: 001
Revises:
Create Date: 2024-01-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "usuario",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nome", sa.String(), nullable=True),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("senha_hash", sa.String(), nullable=False),
        sa.Column("perfil", sa.String(), nullable=False),
        sa.Column("ativo", sa.Boolean(), nullable=False),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    op.create_index(op.f("ix_usuario_id"), "usuario", ["id"], unique=False)

    op.create_table(
        "configuracao",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nome_evento", sa.String(), nullable=True),
        sa.Column("data_evento", sa.Date(), nullable=True),
        sa.Column("capacidade_maxima", sa.Integer(), nullable=True),
        sa.Column("valor_ingresso", sa.Numeric(10, 2), nullable=True),
        sa.Column("stone_hmac_secret", sa.String(), nullable=True),
        sa.Column("allowed_origins", sa.String(), nullable=True),
        sa.Column("whatsapp_api_url", sa.String(), nullable=True),
        sa.Column("whatsapp_token", sa.String(), nullable=True),
        sa.Column("atualizado_em", sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_configuracao_id"), "configuracao", ["id"], unique=False)

    op.create_table(
        "lead",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("nome", sa.String(), nullable=False),
        sa.Column("whatsapp", sa.String(), nullable=False),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("cidade", sa.String(), nullable=True),
        sa.Column("estado", sa.String(), nullable=True),
        sa.Column("origem", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("valor_pago", sa.Numeric(10, 2), nullable=True),
        sa.Column("data_entrada", sa.DateTime(), nullable=False),
        sa.Column("data_pagamento", sa.DateTime(), nullable=True),
        sa.Column("id_transacao_stone", sa.String(), nullable=True),
        sa.Column("utm_source", sa.String(), nullable=True),
        sa.Column("utm_medium", sa.String(), nullable=True),
        sa.Column("utm_campaign", sa.String(), nullable=True),
        sa.Column("criado_por", sa.Integer(), nullable=True),
        sa.Column("atualizado_em", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["criado_por"], ["usuario.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("whatsapp"),
        sa.UniqueConstraint("id_transacao_stone"),
    )
    op.create_index(op.f("ix_lead_id"), "lead", ["id"], unique=False)

    op.create_table(
        "historico_lead",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("lead_id", sa.Integer(), nullable=False),
        sa.Column("status_anterior", sa.String(), nullable=True),
        sa.Column("status_novo", sa.String(), nullable=True),
        sa.Column("alterado_por", sa.Integer(), nullable=True),
        sa.Column("alterado_por_label", sa.String(), nullable=True),
        sa.Column("data_alteracao", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["alterado_por"], ["usuario.id"]),
        sa.ForeignKeyConstraint(["lead_id"], ["lead.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_historico_lead_id"), "historico_lead", ["id"], unique=False)

    op.create_table(
        "custo",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("descricao", sa.String(), nullable=False),
        sa.Column("categoria", sa.String(), nullable=False),
        sa.Column("valor", sa.Numeric(10, 2), nullable=False),
        sa.Column("data_custo", sa.Date(), nullable=False),
        sa.Column("comprovante_url", sa.String(), nullable=True),
        sa.Column("observacoes", sa.String(), nullable=True),
        sa.Column("criado_por", sa.Integer(), nullable=True),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["criado_por"], ["usuario.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_custo_id"), "custo", ["id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_custo_id"), table_name="custo")
    op.drop_table("custo")
    op.drop_index(op.f("ix_historico_lead_id"), table_name="historico_lead")
    op.drop_table("historico_lead")
    op.drop_index(op.f("ix_lead_id"), table_name="lead")
    op.drop_table("lead")
    op.drop_index(op.f("ix_configuracao_id"), table_name="configuracao")
    op.drop_table("configuracao")
    op.drop_index(op.f("ix_usuario_id"), table_name="usuario")
    op.drop_table("usuario")
