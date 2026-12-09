from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded

from .config import settings
from .core import AppError
from .db import Base, engine
from .ratelimit import limiter
from .routers import common, hiring, manage, work


@asynccontextmanager
async def lifespan(_: FastAPI):
    from . import models  # noqa: F401
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(engine)  # 운영(MySQL)은 alembic upgrade head로 생성
    if settings.seed_on_empty:
        from .seed import seed_if_empty
        seed_if_empty()  # 운영 컨테이너는 uvicorn 워커를 띄우기 전에 `python -m app.seed`로 먼저 채운다
    yield


app = FastAPI(title="my-vdream API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json", lifespan=lifespan)

app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
async def rate_limited(_: Request, e: RateLimitExceeded):
    return JSONResponse({"error": {"code": "RATE_LIMITED", "message": "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."}}, status_code=429)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """운영에서는 Caddy도 같은 헤더를 붙인다. 개발·테스트에서도 API 응답이 같은 정책을 갖도록 여기서도 붙인다."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/v1/files/"):  # 사용자가 올린 파일은 문서로 실행되지 않게 한다
        response.headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response


app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","), allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(AppError)
async def app_error(_: Request, e: AppError):
    return JSONResponse({"error": {"code": e.code, "message": e.message}}, status_code=e.status)


# 요청 항목 이름을 화면에 보여 줄 말로 바꾼다. 여기에 없는 항목은 내부 이름을 드러내지 않고 이유만 알려 준다
FIELD_LABELS = {
    "plannedDate": "퇴사 예정일", "confirmedDate": "확정 퇴사일", "startDate": "시작일", "endDate": "종료일", "birthDate": "생년월일",
    "expectedStartDate": "근무 시작 예정일", "expectedEndDate": "계약 종료 예정일", "deadlineDate": "마감 예정일", "dueDate": "기한",
    "workDate": "근무일", "interviewAt": "면접 일시", "counseledAt": "상담 일시", "checkIn": "출근 시각", "checkOut": "퇴근 시각",
    "workStartTime": "근무 시작 시각", "workEndTime": "근무 종료 시각", "date_from": "기간 시작", "date_to": "기간 종료", "from": "시작일", "to": "종료일",
    "month": "월", "year": "연도", "title": "제목", "content": "내용", "body": "내용", "reason": "사유", "note": "메모", "comment": "의견",
    "name": "이름", "loginId": "아이디", "password": "비밀번호", "currentPassword": "현재 비밀번호", "newPassword": "새 비밀번호",
    "phone": "휴대폰번호", "email": "이메일", "role": "역할", "status": "상태", "companyId": "기업", "managerId": "담당 매니저",
    "employmentId": "근로자", "workerId": "근로자", "recipientIds": "받는 사람", "audience": "공개 범위", "leaveType": "휴가 종류",
    "weeklyWorkHours": "주 소정근로시간", "salaryAmount": "급여", "headcount": "모집 인원", "breakMinutes": "휴게 시간",
    "annualLeaveDays": "연차 부여일수", "grantedDays": "부여 일수", "minutes": "소요 시간", "conditionScore": "상태 점수",
    "mainDuties": "주요 업무 내용", "jobField": "직무 분야", "workType": "근무 형태", "workLocation": "근무 장소", "workDays": "근무 요일",
    "salaryType": "급여 형태", "contractType": "계약 형태", "jobDescription": "업무 내용", "institution": "기관명", "topic": "주제",
    "method": "방식", "interviewMethod": "면접 방식", "priority": "우선순위", "summary": "하루 요약", "entries": "업무일지 항목",
}


def _reason(kind: str) -> str:
    """pydantic 오류 종류를 사용자가 고칠 수 있는 말로 바꾼다."""
    if kind == "missing":
        return "값을 입력해 주세요."
    if kind.startswith(("date_", "datetime_")):
        return "날짜 형식이 올바르지 않습니다. 연도는 4자리로 입력해 주세요 (예: 2026-12-31)."
    if kind.startswith("time_"):
        return "시각 형식이 올바르지 않습니다 (예: 09:00)."
    if kind.startswith(("int_", "float_", "decimal_")):
        return "숫자로 입력해 주세요."
    if kind == "extra_forbidden":
        return "사용할 수 없는 항목입니다."
    return "값을 확인해 주세요."


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, e: RequestValidationError):
    """형식 오류(날짜·숫자 등)를 내부 항목 이름 대신 화면의 항목 이름과 고칠 방법으로 알려 준다."""
    errors = e.errors()
    parts: list[str] = []
    for err in errors[:3]:
        loc = err.get("loc") or ()
        label = FIELD_LABELS.get(str(loc[-1])) if loc and loc[0] in ("body", "query", "path") else None
        parts.append(f"{label}: {_reason(err.get('type', ''))}" if label else _reason(err.get("type", "")))
    msg = "입력값을 확인해 주세요." + (f" {' '.join(dict.fromkeys(parts))}" if parts else "")
    # details의 ctx에는 예외 객체가 들어 있을 수 있어 JSON으로 바꿀 수 있는 값만 남긴다
    details = [{"loc": [str(x) for x in err.get("loc", ())], "type": err.get("type"), "msg": err.get("msg")} for err in errors[:5]]
    return JSONResponse({"error": {"code": "VALIDATION_ERROR", "message": msg, "details": details}}, status_code=422)


for r in (common.router, hiring.router, work.router, manage.router):
    app.include_router(r, prefix="/api/v1")


@app.get("/api/health")
def health():
    with engine.connect() as c:
        c.exec_driver_sql("SELECT 1")
    return {"status": "ok"}
