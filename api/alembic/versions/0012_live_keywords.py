"""live sessions: key words that make a clip when said

Revision ID: 0012
Revises: 0011
"""
from alembic import op
import sqlalchemy as sa


revision = '0012'
down_revision = '0011'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('live_sessions', sa.Column('keywords', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('live_sessions', 'keywords')
