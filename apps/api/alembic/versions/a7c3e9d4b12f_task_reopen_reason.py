"""task reopen reason

Revision ID: a7c3e9d4b12f
Revises: fc1aeabef13d
Create Date: 2026-12-09 10:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'a7c3e9d4b12f'
down_revision: Union[str, Sequence[str], None] = 'fc1aeabef13d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """업무 재오픈 사유를 업무 상세에 보여 주기 위해 저장한다."""
    op.add_column('tasks', sa.Column('reopen_reason', sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column('tasks', 'reopen_reason')
