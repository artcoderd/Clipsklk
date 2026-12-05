"""user templates; Clipeo's shared music library (owner uploads with a mood)

Revision ID: 0011
Revises: 0010
"""
from alembic import op
import sqlalchemy as sa


revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('library_items', sa.Column('shared', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('library_items', sa.Column('mood', sa.String(length=16), nullable=True))
    op.create_table(
        'user_templates',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('name', sa.String(length=40), nullable=False),
        sa.Column('data', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_user_templates_user_id', 'user_templates', ['user_id'])


def downgrade() -> None:
    op.drop_index('ix_user_templates_user_id', 'user_templates')
    op.drop_table('user_templates')
    op.drop_column('library_items', 'mood')
    op.drop_column('library_items', 'shared')
