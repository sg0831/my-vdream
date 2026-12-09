FROM python:3.12-slim AS builder
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
WORKDIR /app
# 가상환경을 /app 밖에 둔다. 개발 서버가 소스 폴더를 /app에 통째로 연결해도 가려지지 않는다
ENV UV_PROJECT_ENVIRONMENT=/opt/venv
COPY pyproject.toml uv.lock ./
# 잠금 파일 그대로 설치한다 (기술스펙 10.1). 버전이 어긋나면 빌드가 실패한다
RUN uv sync --frozen --no-dev --no-install-project

# 개발·테스트 단계. 루트 compose.yaml이 `target: test`로 쓴다 (개발 서버 api, api-test, integration-test).
# 개발 의존성(pytest, ruff 등)은 여기에만 설치되고 아래 운영 이미지에는 들어가지 않는다
FROM builder AS test
RUN uv sync --frozen --no-install-project
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./
COPY tests ./tests
# 테스트가 작업 폴더에 test.db, test_uploads/를 만들므로 /app을 비root 사용자 소유로 둔다
RUN useradd -m app && chown app /app
ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
CMD ["sh", "-c", "ruff check app tests alembic && python -m pytest -q"]

FROM python:3.12-slim
RUN useradd -m app && mkdir -p /app/uploads && chown app /app/uploads
WORKDIR /app
COPY --from=builder /opt/venv /opt/venv
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./
ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
# 워커 수는 WEB_CONCURRENCY(기본 2). 운영 EC2(t3.micro)는 deploy/docker-compose.yml에서 1로 둔다
CMD ["sh", "-c", "alembic upgrade head && python -m app.seed && uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers ${WEB_CONCURRENCY:-2} --proxy-headers --forwarded-allow-ips=*"]
