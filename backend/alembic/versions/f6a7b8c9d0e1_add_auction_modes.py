"""add_auction_modes

Two ways to run the auction:
  MINI - the real IPL 2027 mini auction: retained players sit in their
         squads and each team has its real remaining purse.
  MEGA - a fresh mega auction: every player (retained ones included) goes
         under the hammer and every team starts with the full purse.

Each player keeps both layouts (set number, set name, base price) so a reset
can switch between modes; `original_team_id` remembers who retained him.

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-12-14 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'f6a7b8c9d0e1'
down_revision: Union[str, Sequence[str], None] = 'e5f6a7b8c9d0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('players', sa.Column('original_team_id', postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        'fk_players_original_team', 'players', 'teams', ['original_team_id'], ['id'], ondelete='SET NULL'
    )
    for prefix in ('mini', 'mega'):
        op.add_column('players', sa.Column(f'{prefix}_set_number', sa.Integer(), nullable=True))
        op.add_column('players', sa.Column(f'{prefix}_set_name', sa.String(), nullable=True))
        op.add_column('players', sa.Column(f'{prefix}_base_price', sa.Numeric(12, 2), nullable=True))
    op.add_column(
        'auction_state',
        sa.Column('mode', sa.String(), server_default='MINI', nullable=False),
    )


def downgrade() -> None:
    op.drop_column('auction_state', 'mode')
    for prefix in ('mega', 'mini'):
        op.drop_column('players', f'{prefix}_base_price')
        op.drop_column('players', f'{prefix}_set_name')
        op.drop_column('players', f'{prefix}_set_number')
    op.drop_constraint('fk_players_original_team', 'players', type_='foreignkey')
    op.drop_column('players', 'original_team_id')
