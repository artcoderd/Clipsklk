"""PC/Mac app: activation codes and the computers they were used on

Revision ID: 0019
Revises: 0018
"""
from alembic import op
import sqlalchemy as sa


revision = '0019'
down_revision = '0018'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'desktop_licenses',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('code', sa.String(length=32), nullable=False),
        sa.Column('note', sa.String(length=200), nullable=False, server_default=''),
        sa.Column('max_devices', sa.Integer(), nullable=False, server_default='2'),
        sa.Column('revoked', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_desktop_licenses_code', 'desktop_licenses', ['code'], unique=True)
    op.create_table(
        'desktop_activations',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('license_id', sa.Integer(), nullable=False),
        sa.Column('device_id', sa.String(length=64), nullable=False),
        sa.Column('device_name', sa.String(length=120), nullable=False, server_default=''),
        sa.Column('platform', sa.String(length=20), nullable=False, server_default=''),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_seen', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['license_id'], ['desktop_licenses.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('license_id', 'device_id'),
    )
    op.create_index('ix_desktop_activations_license_id', 'desktop_activations', ['license_id'])
    op.create_index('ix_desktop_activations_token_hash', 'desktop_activations', ['token_hash'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_desktop_activations_token_hash', table_name='desktop_activations')
    op.drop_index('ix_desktop_activations_license_id', table_name='desktop_activations')
    op.drop_table('desktop_activations')
    op.drop_index('ix_desktop_licenses_code', table_name='desktop_licenses')
    op.drop_table('desktop_licenses')
