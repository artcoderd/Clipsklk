"""jobs: auto_edit (the automatic editor's parts and options)

Revision ID: 0010
Revises: 0009
"""
from alembic import op
import sqlalchemy as sa


revision = '0010'
down_revision = '0009'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('jobs', sa.Column('auto_edit', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('jobs', 'auto_edit')
