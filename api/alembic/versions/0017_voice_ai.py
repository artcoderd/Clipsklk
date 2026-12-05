"""Voz IA (ElevenLabs): which plans include it, and each use (credits)

Revision ID: 0017
Revises: 0016
"""
from alembic import op
import sqlalchemy as sa


revision = '0017'
down_revision = '0016'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('plans', sa.Column('voice_ai', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("UPDATE plans SET voice_ai = true WHERE id IN ('pro', 'ilimitado')")
    op.create_table(
        'voice_usage',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('user_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('kind', sa.String(length=20), nullable=False),
        sa.Column('credits', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('ref', sa.String(length=120), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_voice_usage_user_id', 'voice_usage', ['user_id'])
    op.create_index('ix_voice_usage_created_at', 'voice_usage', ['created_at'])


def downgrade() -> None:
    op.drop_index('ix_voice_usage_created_at', table_name='voice_usage')
    op.drop_index('ix_voice_usage_user_id', table_name='voice_usage')
    op.drop_table('voice_usage')
    op.drop_column('plans', 'voice_ai')
