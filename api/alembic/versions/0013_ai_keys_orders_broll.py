"""each user's own AI keys; store orders; b-roll tags on library items

Revision ID: 0013
Revises: 0012
"""
from alembic import op
import sqlalchemy as sa


revision = '0013'
down_revision = '0012'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('ai_prefs', sa.Column('keys_enc', sa.JSON(), nullable=True))
    op.add_column('library_items', sa.Column('tags', sa.JSON(), nullable=True))
    op.create_table(
        'store_orders',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('product_id', sa.String(length=40), nullable=False),
        sa.Column('product_name', sa.String(length=80), nullable=False),
        sa.Column('price', sa.String(length=40), nullable=False),
        sa.Column('status', sa.String(length=16), nullable=False),
        sa.Column('note', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_store_orders_user_id', 'store_orders', ['user_id'])
    op.create_index('ix_store_orders_status', 'store_orders', ['status'])


def downgrade() -> None:
    op.drop_index('ix_store_orders_status', 'store_orders')
    op.drop_index('ix_store_orders_user_id', 'store_orders')
    op.drop_table('store_orders')
    op.drop_column('library_items', 'tags')
    op.drop_column('ai_prefs', 'keys_enc')
