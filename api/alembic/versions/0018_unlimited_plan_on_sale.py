"""The «Ilimitado» plan goes on sale: visible, US$30.99/mes

Revision ID: 0018
Revises: 0017
"""
from alembic import op


revision = '0018'
down_revision = '0017'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE plans SET active = true, price_cents = 3099, price_label = 'US$30.99/mes' "
               "WHERE id = 'ilimitado'")


def downgrade() -> None:
    op.execute("UPDATE plans SET active = false, price_cents = 9900, price_label = 'US$99/mes' "
               "WHERE id = 'ilimitado'")
