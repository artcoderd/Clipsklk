"""invitation links without an email, usable by several people

Revision ID: 0015
Revises: 0014
"""
from alembic import op
import sqlalchemy as sa


revision = '0015'
down_revision = '0014'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('invitations') as b:
        b.alter_column('email', existing_type=sa.String(length=320), nullable=True)
        b.add_column(sa.Column('max_uses', sa.Integer(), nullable=False, server_default='1'))
        b.add_column(sa.Column('uses', sa.Integer(), nullable=False, server_default='0'))


def downgrade() -> None:
    with op.batch_alter_table('invitations') as b:
        b.drop_column('uses')
        b.drop_column('max_uses')
        b.alter_column('email', existing_type=sa.String(length=320), nullable=False)
