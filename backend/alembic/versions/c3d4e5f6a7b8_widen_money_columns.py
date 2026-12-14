"""widen_money_columns

Money columns were Numeric(10, 2), which tops out at ₹9,99,99,999.99 (just
under ₹10 Cr), so any bid or sale of ₹10 Cr or more failed with a numeric
overflow. Widen them to Numeric(12, 2), the same as teams.purse_balance
(up to ₹999 Cr). All amounts are stored in rupees.

Also restores players.base_price / players.sold_price: a1b2c3d4e5f6 dropped
them and no later migration added them back, so a database built from the
migration chain alone had no price columns. They are added if missing and
widened if present.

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
    existing = {
        table: {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
        for table in {t for t, _ in MONEY_COLUMNS}
    }
    for table, column in MONEY_COLUMNS:
        if column not in existing[table]:
            op.add_column(table, sa.Column(column, sa.Numeric(precision=12, scale=2), nullable=True))
            continue
        op.alter_column(
            table, column,
            type_=sa.Numeric(precision=12, scale=2),
            existing_type=sa.Numeric(precision=10, scale=2),
            existing_nullable=True,
        )


def downgrade() -> None:
    """Downgrade schema.

    Fails if any stored amount is ₹10 Cr or more; lower those values first.
    Columns this migration added are kept (narrowed), not dropped.
    """
    for table, column in MONEY_COLUMNS:
        op.alter_column(
            table, column,
            type_=sa.Numeric(precision=10, scale=2),
            existing_type=sa.Numeric(precision=12, scale=2),
            existing_nullable=True,
        )
