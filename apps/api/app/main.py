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


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, e: RequestValidationError):
    errors = e.errors()
    fields = [str(err["loc"][-1]) for err in errors[:3] if err.get("loc") and err["loc"][0] in ("body", "query", "path")]
    msg = "입력값을 확인해 주세요." + (f" (항목: {', '.join(dict.fromkeys(fields))})" if fields else "")
    return JSONResponse({"error": {"code": "VALIDATION_ERROR", "message": msg, "details": errors[:5]}}, status_code=422)


for r in (common.router, hiring.router, work.router, manage.router):
    app.include_router(r, prefix="/api/v1")


@app.get("/api/health")
def health():
    with engine.connect() as c:
        c.exec_driver_sql("SELECT 1")
    return {"status": "ok"}


