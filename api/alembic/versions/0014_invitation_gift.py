"""invitations can carry a gift: a plan for N months and extra minutes

Revision ID: 0014
Revises: 0013
"""
from alembic import op
import sqlalchemy as sa


revision = '0014'
down_revision = '0013'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('invitations', sa.Column('gift_plan_id', sa.String(length=32), nullable=True))
    op.add_column('invitations', sa.Column('gift_months', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('invitations', sa.Column('gift_minutes', sa.Integer(), nullable=False, server_default='0'))


def downgrade() -> None:
    op.drop_column('invitations', 'gift_minutes')
    op.drop_column('invitations', 'gift_months')
    op.drop_column('invitations', 'gift_plan_id')
