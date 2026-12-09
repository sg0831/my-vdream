# my-vdream

장애인 재택근무 관리 시스템. 브이드림의 재택근무 관리 방식을 벤치마킹해 **근로자 · 기업 담당자 · 브이드림 매니저 · 시스템관리자**가 채용부터 근태, 업무, 업무일지, 쪽지, 월간 장애인 고용 리포트까지 같은 정보를 보는 웹 서비스입니다. 브이드림 개발자 지원을 위한 2주 포트폴리오 프로젝트입니다.

- 데모: `https://<도메인>` (랜딩의 역할 버튼으로 비밀번호 없이 체험)
- 바로 가기: `/demo/worker` · `/demo/company` · `/demo/manager` · `/demo/admin` (해당 역할로 즉시 로그인)
- 설계 문서: [docs/](docs/) (개요 · 요구기능 · DB · 기술스펙 · 개발 계획)
- 구현 현황과 검증 결과: [docs/06-unimplemented-features.md](docs/06-unimplemented-features.md) (요구기능 163개 전부 구현, Lighthouse 접근성 100)
- 코드 읽는 법: [docs/07-code-tutorial.md](docs/07-code-tutorial.md) (읽는 순서, 파일·함수별 역할, 검수 체크리스트)

## 데모 계정

| 역할 | 아이디 | 비고 |
|---|---|---|
| 근로자 | `demo.worker` | 중증 시각장애, (주)하늘데이터 재직 |
| 기업 담당자 | `demo.company` | (주)하늘데이터 |
| 브이드림 매니저 | `demo.manager` | 하늘데이터·누리커머스 담당 |
| 시스템관리자 | `demo.admin` | 데모 데이터 초기화 가능 |

비밀번호는 환경 변수 `DEMO_PASSWORD`(기본 `demo1234!`). 데모 계정은 비밀번호를 바꿀 수 없습니다.

## 주요 기능

- **근로자 모바일 화면** (`/m`): 데스크톱에서는 390×844 휴대폰 프레임 안에, 실제 휴대폰에서는 전체 화면으로 표시. 출퇴근, 업무 시작·완료, 업무일지 작성·제출(산출물 첨부), 휴가, 지원, 쪽지
- **기업 담당자** (`/admin`): 업무 배정, 업무일지 확인·보완 요청, 근태 정정, 휴가 승인, 채용 진행, **월간 장애인 고용 리포트**(공단 기준 월 60시간·중증 2배수·16일 참고 판정, 엑셀, A4 인쇄)
- **브이드림 매니저** (`/admin`): 공고 승인, 채용 진행, 퇴사 승인, 상담보고서(상태 점수 추이), 모든 사용자에게 쪽지·단체 발송
- **쪽지 규칙**: 근로자·기업 담당자는 자기 기업의 담당 매니저에게만 보낼 수 있고, 대상 목록에도 그 매니저만 보입니다. 목록 API와 발송 API가 같은 규칙 함수(`app/domain.py`)를 씁니다
- **배치 없음**: 재직 상태·결근·공고 마감은 저장하지 않고 요청 시 오늘 날짜로 계산
- **브랜드 컬러**: 브이드림·브이매치·브이워크 사이트에서 수집한 민트 `#2EB6AA`·바이올렛 `#584C9D` (로고 미사용)

## 아키텍처

```
Browser (React SPA: / · /m · /admin · /system)
   │ HTTPS
Caddy (자동 TLS, 정적 파일, /api 프록시)
   │
FastAPI (SQLAlchemy 2) ── MySQL 8.4
   └── AWS S3 (업무일지 산출물)
```

| 영역 | 기술 |
|---|---|
| 백엔드 | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, PyJWT, slowapi, openpyxl |
| 프론트엔드 | React 18, TypeScript, Vite 5, MUI 6, TanStack Query, Recharts, Vitest, openapi-typescript |
| 인프라 | Docker Compose, Caddy, AWS EC2·S3, GitHub Actions, GHCR |

## 로컬 실행

Docker만 있으면 됩니다. 개발 · 테스트 · 배포 모두 컨테이너 안에서 하며, 호스트에 Python · Node · MySQL을 설치하지 않습니다.

| 하려는 일 | 명령 (저장소 루트) |
|---|---|
| 개발 서버 (저장하면 바로 반영) | `docker compose up --build` |
| 운영 구성 그대로 실행 | `docker compose -f compose.prod.yaml up -d --build` |
| 유닛 테스트 | `docker compose run --rm --build api-test` · `docker compose run --rm --build web-test` |
| 통합 테스트 (MySQL · S3 · 운영 이미지 API) | `docker compose run --rm --build integration-test` |

### 개발 서버

```bash
docker compose up --build
```

- 웹 http://localhost:5173 · API 문서 http://localhost:8000/api/docs
- MySQL · API(uvicorn `--reload`) · 웹(Vite 개발 서버)이 뜹니다. `apps/api/app`, `apps/web/src`를 컨테이너에 연결해 두어 파일을 저장하면 바로 반영됩니다.
- 처음 뜰 때 DB 마이그레이션과 최근 3개월 데모 데이터 생성이 자동으로 실행됩니다. 랜딩의 역할 버튼으로 비밀번호 없이 들어갑니다.
- 의존성(`pyproject.toml`·`uv.lock`·`package.json`)을 바꿨으면 `docker compose up --build`로 다시 띄웁니다. 마이그레이션을 추가했으면 `docker compose restart api`(시작할 때 `alembic upgrade head` 실행).
- 종료는 `docker compose down`. 개발 DB까지 지우고 처음 상태로 되돌리려면 `docker compose down -v`.

### 운영 구성 그대로 실행

운영 이미지를 로컬에서 빌드해 Caddy · API · 웹(정적 파일) · MySQL을 운영과 같은 구성으로 띄웁니다.

```bash
docker compose -f compose.prod.yaml up -d --build
```

- 웹 http://localhost:8088 · API 문서 http://localhost:8088/api/docs
- `compose.prod.yaml`이 `deploy/docker-compose.yml`(운영 구성)에 로컬용 설정(`docker-compose.local.yml`, `local.env`)을 얹어 불러옵니다.
- 로그는 `docker compose -f compose.prod.yaml logs -f api`, 종료는 `docker compose -f compose.prod.yaml down`(데이터까지 지우려면 `-v`).
- 개발 서버와 프로젝트 이름·포트·볼륨이 달라 동시에 띄워도 됩니다. 실제 서버 배포는 아래 "배포 (AWS)"를 봅니다.

### 개발 중 자주 쓰는 작업

모두 컨테이너 안에서 실행하고, 결과 파일(`uv.lock`, `package-lock.json`, 마이그레이션, 생성된 타입)은 저장소에 바로 남습니다.

| 하려는 일 | 명령 (저장소 루트) |
|---|---|
| 린트 · 타입 검사 | `docker compose run --rm --no-deps api ruff check app tests alembic` · `docker compose run --rm --no-deps web npx tsc --noEmit` |
| 백엔드 의존성 변경 | `apps/api/pyproject.toml` 수정 → `docker compose run --rm --no-deps api uv lock` → `docker compose up --build` |
| 프론트 의존성 변경 | `docker compose run --rm --no-deps web npm install --package-lock-only <패키지>` → `docker compose up --build` |
| 마이그레이션 생성 | (개발 서버가 떠 있는 상태에서) `docker compose exec api alembic revision --autogenerate -m "설명"` → 검토 → `docker compose restart api` |
| OpenAPI · 프론트 타입 재생성 | `bash scripts/generate-types.sh` |
| 데모 데이터 다시 넣기 | `docker compose exec api python -c "from app.seed import reset_and_seed; reset_and_seed()"` (또는 시스템관리자 화면의 데모 초기화) |
| 프론트 운영 빌드 확인 | `docker compose -f compose.prod.yaml build web-build` |

- `scripts/generate-types.sh`는 위 `docker compose` 명령 두 개를 묶은 셸 스크립트입니다.
- 커밋 전 검사를 자동으로 돌리려면 `git config core.hooksPath .githooks` (바뀐 영역에 따라 ruff, tsc를 컨테이너에서 실행).

## 테스트

Docker만 있으면 됩니다. 모든 테스트 명령은 통과하면 종료 코드 0, 하나라도 실패하면 0이 아닌 종료 코드로 끝납니다.

### 유닛 테스트

```bash
docker compose run --rm --build api-test
```

```bash
docker compose run --rm --build web-test
```

둘을 한 번에 돌릴 때(한쪽이 실패하면 다른 쪽도 바로 중단):

```bash
docker compose up --build --abort-on-container-failure api-test web-test
```

- `api-test`: `ruff check` → `pytest` (37 passed, 3 skipped). 컨테이너 안의 SQLite를 쓰고, 외부 서버가 필요한 통합 테스트 3개(S3, 실행 중인 API)는 건너뜁니다.
- `web-test`: `tsc --noEmit` → `vitest run` (6개)

### 통합 테스트

```bash
docker compose run --rm --build integration-test
```

- 일회용 MySQL 8.4(`test-mysql`), S3 호환 서버(`test-s3`, moto), **운영 이미지로 띄운 API**(`test-api`)를 먼저 올린 뒤 그 위에서 돌립니다.
- 순서: `alembic upgrade head` → `alembic check`(모델과 마이그레이션 일치) → `pytest` 전체를 MySQL에서(39 passed. 이 중 2개는 `test-api`에 HTTP로 요청) → S3 업로드·다운로드·삭제 테스트(1 passed)
- 개발 DB와는 별개의 컨테이너(tmpfs)라 개발 데이터를 건드리지 않습니다.

### 실제 AWS S3 확인 (수동, 선택)

CI의 S3 테스트는 S3 호환 서버(moto)에서 돕니다. 실제 버킷과 IAM 권한까지 확인하려면 `compose.s3.yaml`을 덧붙여 씁니다. CI에서는 돌지 않습니다.

1. S3 버킷(비공개, `ap-northeast-2`)과, 그 버킷에 `s3:PutObject`·`s3:GetObject`·`s3:DeleteObject`만 허용한 IAM 사용자·액세스 키를 만든다 (`s3:ListBucket`은 주지 않는다. 테스트는 삭제 확인 때 받는 403을 '객체 없음'으로 본다)
2. `s3.local.env.example`을 `s3.local.env`로 복사해 버킷 이름과 키를 채운다 (`.gitignore`에 있어 커밋되지 않는다)
3. 자동 확인: 올리기 → 임시 링크 내려받기 → 첨부 삭제·사진 교체 시 이전 객체 삭제까지 확인하고, 올린 객체는 지웁니다

```bash
docker compose -f compose.yaml -f compose.s3.yaml run --rm --build s3-check
```

4. 화면 확인(선택): `docker compose -f compose.yaml -f compose.s3.yaml up --build` → http://localhost:5173. 개발 DB와 분리된 DB로 뜨므로 데모 데이터와 샘플 PDF가 새로 만들어져 S3에 올라갑니다. 끝나면 `docker compose -f compose.yaml -f compose.s3.yaml down` (개발 DB 볼륨까지 지우는 `-v`는 쓰지 않습니다)
5. 확인이 끝나면 IAM 콘솔에서 액세스 키를 비활성화·삭제합니다. 운영 EC2는 키 대신 같은 정책의 IAM 역할을 씁니다

### 정리

테스트 서비스는 `test` profile이라 `docker compose up`(개발 서버)에는 포함되지 않습니다. 통합 테스트가 띄운 `test-*` 컨테이너는 끝난 뒤에도 남아 있으므로 아래로 내립니다.

```bash
docker compose --profile test down
```

- 개발 서버도 함께 내려갑니다(개발 DB 볼륨은 유지). 개발 서버는 두고 테스트 컨테이너만 내리려면 `docker compose down integration-test test-api test-mysql test-s3`.
- 개발·테스트 이미지는 각 Dockerfile의 `test` 단계로 만들며, 개발 의존성(pytest·ruff 등)은 운영 이미지에 들어가지 않습니다.

- 백엔드 37개: 검수 회귀 테스트 21개, 고용 인정 판정 경계값, 시급 환산, 쪽지 권한(다른 기업 매니저에게 보내면 403), 리포트 판정 네 종류, 근로자 하루 흐름, 채용 흐름, 비활성 기업 로그인 차단, 증명사진 권한, 필터, 대시보드
- 의존성 잠금: Dockerfile은 `apps/api/uv.lock`, `apps/web/package-lock.json`대로 설치한다. 갱신 방법은 위 "개발 중 자주 쓰는 작업"
- 랜딩의 GitHub 링크는 빌드 시 `VITE_GITHUB_URL`로 넣는다 (배포 워크플로가 자동 지정)

## 브랜치 전략과 CI/CD

- **GitHub Flow**: `main` 보호(PR 필수, CI 통과 필수), `feat/*`·`fix/*` 브랜치, squash merge
- **CI** (`.github/workflows/ci.yml`): 로컬과 같은 `docker compose` 명령을 그대로 실행한다. `api`(`api-test`), `web`(OpenAPI 타입 생성물 일치 검사 + `web-test`), `integration`(`integration-test` + 운영 이미지 빌드)
- **CD** (`.github/workflows/deploy.yml`): `main`의 커밋이 **CI(api·web·integration)를 모두 통과한 뒤에만** 실행된다(`workflow_run`). 그 커밋으로 고정해 이미지를 GHCR에 `sha-<커밋>`으로 푸시 → SSH(호스트 키 지문 고정)로 EC2 작업 폴더를 같은 커밋으로 맞춤 → `IMAGE_TAG=sha-<커밋> deploy/deploy.sh`
- `deploy.sh`: 배포 전 DB 백업(`backups/`, 최근 10개) → 기동 → 서버 안 헬스 체크 → 실패하면 직전 정상 태그로 자동 롤백하고 잡을 실패시킨다. `latest` 태그로는 배포하지 않는다
- 수동 롤백: EC2에서 `IMAGE_TAG=sha-<이전 커밋> bash deploy/deploy.sh`

## 배포 (AWS)

1. EC2(t3.micro, Ubuntu 24.04, CPU 크레딧 standard) 생성, 탄력적 IP, 보안 그룹 80·443·22(22는 GitHub Actions 러너가 SSH로 배포하므로 전체 허용. 접속은 SSH 키로만), S3 접근 IAM 역할(해당 버킷 `PutObject`·`GetObject`·`DeleteObject`)
2. 도메인 A 레코드를 탄력적 IP로
3. `bash deploy/ec2-bootstrap.sh <저장소 URL>` 후 `.env` 작성. 부트스트랩은 sshd가 ED25519 호스트 키만 제시하도록 설정한다(`/etc/ssh/sshd_config.d/50-my-vdream-hostkey.conf`). 이 설정이 없으면 배포의 SSH 단계가 `host key fingerprint mismatch`로 실패한다
4. GitHub Environment `production`에 `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, `EC2_HOST_FINGERPRINT`(부트스트랩이 출력하는 `SHA256:…` ED25519 호스트 키 지문), `DOMAIN` 등록. Environment에 필수 검토자(required reviewers)를 두면 배포 전 승인 단계도 생긴다
5. 첫 배포는 `main`에 머지하거나 Actions에서 deploy 수동 실행

## 확장 계획

전체 설계(v1.0)는 [docs/archive/my-vdream-v1-full-scope](docs/archive/my-vdream-v1-full-scope)에 있습니다. Flutter 앱, 푸시 알림, 근무 확인, 휴게 기록, 설문 양식 빌더, 재직 중 이직 지원과 조건부 퇴사 승인, 근로계약 갱신 이력, 공휴일·휴무일 관리가 포함됩니다.

토큰을 `localStorage`에 두는 것은 데모 단순화를 위한 선택이며, 운영에서는 HttpOnly 쿠키 + 리프레시 토큰 회전(v1.0 설계)으로 바꿉니다.
