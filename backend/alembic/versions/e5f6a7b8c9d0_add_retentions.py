"""add_retentions

Retained players: `players.is_retained` marks a player kept by a team before
the auction (already in the squad, never goes under the hammer, untouched by
reset). `teams.starting_purse` is the purse each team enters the auction with
(after its retentions); reset restores purse_balance to it.

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-12-14 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e5f6a7b8c9d0'
down_revision: Union[str, Sequence[str], None] = 'd4e5f6a7b8c9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'players',
        sa.Column('is_retained', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    )
    op.add_column('teams', sa.Column('starting_purse', sa.Numeric(12, 2), nullable=True))


def downgrade() -> None:
    op.drop_column('teams', 'starting_purse')
    op.drop_column('players', 'is_retained')
