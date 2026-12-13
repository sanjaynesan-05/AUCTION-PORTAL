"""widen_money_columns

Money columns were Numeric(10, 2), which tops out at ₹9,99,99,999.99 (just
under ₹10 Cr), so any bid or sale of ₹10 Cr or more failed with a numeric
overflow. Widen them to Numeric(12, 2), the same as teams.purse_balance
(up to ₹999 Cr). All amounts are stored in rupees.

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-13 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c3d4e5f6a7b8'
down_revision: Union[str, Sequence[str], None] = 'b2c3d4e5f6a7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

MONEY_COLUMNS = [
    ('players', 'base_price'),
    ('players', 'sold_price'),
    ('auction_state', 'current_bid'),
    ('bids', 'amount'),
]


def upgrade() -> None:
    """Upgrade schema."""
    for table, column in MONEY_COLUMNS:
        op.alter_column(
            table, column,
            type_=sa.Numeric(precision=12, scale=2),
            existing_type=sa.Numeric(precision=10, scale=2),
            existing_nullable=True,
        )


def downgrade() -> None:
    """Downgrade schema.

    Fails if any stored amount is ₹10 Cr or more; lower those values first.
    """
    for table, column in MONEY_COLUMNS:
        op.alter_column(
            table, column,
            type_=sa.Numeric(precision=10, scale=2),
            existing_type=sa.Numeric(precision=12, scale=2),
            existing_nullable=True,
        )
