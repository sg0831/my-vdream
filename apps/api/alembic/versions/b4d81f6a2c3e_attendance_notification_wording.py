"""attendance notification wording

Revision ID: b4d81f6a2c3e
Revises: a7c3e9d4b12f
Create Date: 2026-12-09 22:00:00.000000

"""
import re
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'b4d81f6a2c3e'
down_revision: Union[str, Sequence[str], None] = 'a7c3e9d4b12f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OLD = re.compile(r"^(?P<name>.+) (?P<minutes>\d+)분 (?P<kind>지각|조퇴)$")


def readable_body(body: str) -> str | None:
    """'김민지 571분 지각' → '김민지 9시간 31분 지각'. 바꿀 필요가 없으면 None.

    app.labels.duration_ko와 같은 규칙이다. 마이그레이션은 나중에 바뀔 수 있는 앱 코드를 불러오지 않는다.
    """
    m = _OLD.match(body or "")
    if not m or int(m["minutes"]) < 60:
        return None
    h, rest = divmod(int(m["minutes"]), 60)
    duration = f"{h}시간 {rest}분" if rest else f"{h}시간"
    return f"{m['name']} {duration} {m['kind']}"


def upgrade() -> None:
    """지각·조퇴 알림이 분 단위('571분 지각')로 저장된 옛 문구를 지금 형식('9시간 31분 지각')으로 고친다."""
    t = sa.table('notifications', sa.column('id', sa.Integer), sa.column('type', sa.String), sa.column('body', sa.String))
    conn = op.get_bind()
    rows = conn.execute(sa.select(t.c.id, t.c.body).where(t.c.type.in_(['ATTENDANCE_LATE', 'ATTENDANCE_EARLY_LEAVE']))).all()
    for id_, body in rows:
        new = readable_body(body)
        if new:
            conn.execute(sa.update(t).where(t.c.id == id_).values(body=new))


def downgrade() -> None:
    """문구만 읽기 쉽게 바꾼 것이라 되돌리지 않는다."""
