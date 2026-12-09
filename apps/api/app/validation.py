"""입력값 업무 규칙 검사. 실패하면 화면에 그대로 보여 줄 수 있는 문장으로 VALIDATION_ERROR를 낸다."""
from datetime import date, time
from decimal import Decimal

from .core import AppError
from .domain import DAYS


def check(cond: bool, msg: str, code: str = "VALIDATION_ERROR") -> None:
    if not cond:
        raise AppError(code, msg)


def required_text(v: str | None, label: str) -> str:
    v = (v or "").strip()
    check(bool(v), f"{label}을(를) 입력해 주세요.")
    return v


def work_days(v: str | None) -> str:
    """'MON,WED' 같은 근무 요일 문자열을 검사하고 요일 순서로 정리한다."""
    tokens = [t.strip().upper() for t in (v or "").split(",") if t.strip()]
    check(bool(tokens), "근무 요일을 하나 이상 선택해 주세요.")
    check(all(t in DAYS for t in tokens), "근무 요일 형식이 올바르지 않습니다.")
    return ",".join(d for d in DAYS if d in tokens)


def work_hours(start: time, end: time, weekly: Decimal) -> None:
    check(end > start, "근무 종료 시각은 시작 시각보다 늦어야 합니다.")
    check(Decimal(0) < weekly <= Decimal(52), "주 소정근로시간은 0시간 초과 52시간 이하로 입력해 주세요.")


def date_order(start: date | None, end: date | None, msg: str = "종료일은 시작일 이후여야 합니다.") -> None:
    if start and end:
        check(end >= start, msg)


def positive(v: int | Decimal | None, label: str) -> None:
    check(v is not None and v > 0, f"{label}은(는) 0보다 커야 합니다.")
