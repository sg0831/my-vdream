# my-vdream 코드 읽는 법

| 항목 | 내용 |
|---|---|
| 작성일 | 2026-12-01 |
| 대상 | 이 코드를 처음 받아 검수하거나 이어서 개발할 사람 |
| 목적 | 어디부터 어떤 순서로 읽으면 되는지, 파일·함수·클래스가 각각 무슨 일을 하는지 안내 |

무엇을 만들려는 프로젝트인지는 [01 개요](01-project-overview.md), 기능 목록은 [02 요구기능](02-functional-requirements.md), 테이블은 [03 DB](03-database-schema.md)를 본다. 이 문서는 **코드**만 다룬다.

---

## 0. 먼저 알아둘 것

### 0.1 전체 그림

```
브라우저 (React SPA)  ──/api/v1/*──▶  FastAPI  ──▶  MySQL(운영·개발·통합 테스트) / SQLite(유닛 테스트)
  apps/web                             apps/api        파일은 S3(운영) / 로컬 폴더(개발)
```

- 코드는 약 6,800줄이다. 백엔드 약 4,000줄, 프론트 약 2,800줄(생성 파일 제외).
- 백엔드는 **요청 하나 = 라우터 함수 하나**로 끝난다. 서비스·리포지토리 계층이 따로 없어서, 엔드포인트 함수만 읽으면 그 기능의 전부가 보인다.
- 프론트는 **역할 영역 하나 = 파일 하나**다. 화면 컴포넌트가 같은 파일에 위에서 아래로 나열돼 있고, 파일 맨 아래 `Routes`가 목차 역할을 한다.

### 0.2 폴더 구조

```
apps/api/app/          백엔드 본체
  main.py              앱 조립, 오류 응답 형식, 시작 시 시드
  config.py            환경 변수
  db.py                DB 연결, 세션, 공통 컬럼
  enums.py             모든 상태·유형 코드
  models.py            테이블 23개
  domain.py            날짜로 계산하는 상태, 쪽지 대상 규칙, 고용 인정 판정
  core.py              로그인·권한, 오류, 응답 직렬화, 알림
  schemas.py           요청 본문 공통 기반 클래스
  storage.py           파일 업로드·내려받기
  labels.py            엑셀용 한국어 표기
  ratelimit.py         요청 속도 제한
  seed.py              데모 데이터
  routers/
    common.py          인증, 알림, 공지, 시스템관리 (21개)
    hiring.py          이력서, 구직, 공고, 지원, 재직·계약, 퇴사 (34개)
    work.py            근태, 휴가, 업무, 업무일지, 파일 (40개)
    manage.py          상담, 쪽지, 고용 리포트, 대시보드 (14개)
apps/api/tests/        pytest
apps/api/alembic/      운영 DB 마이그레이션

apps/web/src/          프론트 본체
  main.tsx             진입점, 테마, 최상위 경로
  auth.tsx             로그인 상태
  api.ts               서버 호출
  labels.ts            코드 → 한국어, 날짜·시간 표시
  theme.ts             색·글꼴
  ui.tsx               공용 부품과 훅
  shared.tsx           쪽지·알림·공지 (모든 역할 공용)
  pages/Landing.tsx    랜딩
  pages/mobile/        근로자 화면 (/m)
  pages/admin/         기업 담당자·매니저 화면 (/admin)
  pages/system.tsx     시스템관리자 화면 (/system)
  api-schema.d.ts      OpenAPI에서 자동 생성 (손대지 않는다)

deploy/                Docker Compose, Caddy, 배포 스크립트
.github/workflows/     ci.yml(검사), deploy.yml(배포)
scripts/               OpenAPI → TypeScript 타입 생성
```

### 0.3 실행해 놓고 읽기

코드를 읽을 때는 화면을 띄워 놓고 눌러 보면서 따라가는 것이 가장 빠르다. Docker만 있으면 저장소 루트에서 한 줄로 개발 서버(MySQL · API · 웹)가 뜬다. 호스트에 Python·Node는 필요 없다.

```bash
docker compose up --build
```

- `http://localhost:5173` 랜딩에서 역할 버튼을 누르면 비밀번호 없이 들어간다.
- `http://localhost:8000/api/docs`에 모든 API 목록이 있다(Swagger). 엔드포인트를 찾을 때 여기서 검색하면 편하다.
- 처음 뜰 때 마이그레이션과 데모 데이터 생성이 자동으로 실행된다.
- `apps/api/app`과 `apps/web/src`의 파일을 고쳐 저장하면 바로 반영된다(uvicorn `--reload`, Vite HMR).
- 서버 로그는 터미널에 그대로 나온다. 종료는 `Ctrl+C` 후 `docker compose down`(개발 DB까지 지우려면 `-v`).

운영과 같은 구성(Caddy · API · 정적 웹 · MySQL)으로 보려면 `docker compose -f compose.prod.yaml up -d --build` 후 `http://localhost:8088`을 연다. `compose.prod.yaml`은 `deploy/docker-compose.yml`(운영 구성)에 로컬용 설정을 얹어 불러올 뿐이다.

### 0.4 이름 약어

코드 전체에서 같은 약어를 쓴다. 이것만 알면 대부분 읽힌다.

| 약어 | 뜻 |
|---|---|
| `WK`, `CM`, `VM`, `SA` | 근로자, 기업 담당자, 브이드림 매니저, 시스템관리자 |
| `M` | `models` 모듈 (`M.User`, `M.Task` …) |
| `AS`, `PS`, `RS` | 지원 상태, 공고 상태, 퇴사 신청 상태 |
| `AT`, `LS`, `TS`, `WS` | 근태 상태, 휴가 상태, 업무 상태, 업무일지 상태 |
| `e`, `c`, `p`, `u` | 재직(employment), 계약(contract), 프로필 또는 공고, 사용자 |
| `ok()`, `ser()` | 성공 응답 포장, 모델 → JSON |
| `useQ`, `useAct` | (프론트) 조회 훅, 변경 요청 훅 |
| `lb()`, `lbIn()` | (프론트) 코드 → 한국어 |

---

## 1. 백엔드

### 1.1 읽는 순서

| 순서 | 파일 | 줄 수 | 여기서 얻는 것 |
|---|---|---|---|
| 1 | `main.py` | 60 | 앱이 어떻게 조립되는지, 오류 응답 형식 |
| 2 | `enums.py` | 140 | 이 시스템에 어떤 상태·유형이 있는지 |
| 3 | `models.py` | 382 | 테이블과 관계 |
| 4 | `domain.py` | 129 | 핵심 업무 규칙 3가지 |
| 5 | `core.py` | 134 | 로그인·권한이 어떻게 걸리는지 |
| 6 | `routers/common.py` | 371 | 가장 단순한 라우터. 패턴 익히기 |
| 7 | `routers/hiring.py` | 748 | 채용 흐름 (공고 → 지원 → 입사 → 퇴사) |
| 8 | `routers/work.py` | 921 | 매일의 흐름 (출퇴근 → 업무 → 일지) |
| 9 | `routers/manage.py` | 533 | 쪽지, 고용 리포트 |
| 10 | `seed.py`, `storage.py`, `config.py` | - | 필요할 때 |

1~5번(약 850줄)을 먼저 읽으면 라우터는 사전처럼 찾아 읽을 수 있다.

### 1.2 요청 하나가 처리되는 길

"기업 담당자가 휴가를 승인한다"를 예로 든다. `routers/work.py`의 `approve_leave`다.

```python
@router.post("/leaves/{lid}/approve")
def approve_leave(lid: int, user: CurrentUser = Depends(require(CM)), db: Session = Depends(get_db)):
    lv = _get_leave(db, lid, user, LS.PENDING)          # ① 대상 찾기 + 내 기업 것인지 + 상태 확인
    if ... leave_balance(...)["remaining"] < ...:       # ② 업무 규칙 검사
        raise AppError("INSUFFICIENT_LEAVE", "...")
    lv.status, lv.reviewed_by, lv.reviewed_at = ...     # ③ 값 변경
    notify(db, [lv.employment.worker_id], ...)          # ④ 알림 쌓기
    db.commit()                                         # ⑤ 저장
    return ok(leave_out(lv))                            # ⑥ {"data": {...}} 응답
```

모든 엔드포인트가 이 여섯 단계 중 일부로 이루어진다. 검수할 때는 다음을 본다.

- `Depends(require(...))`에 **어떤 역할이 들어 있는가** → 권한표(요구기능 부록)와 맞는지
- ①에서 **남의 기업·남의 데이터를 막는가** (`company_id != user.company_id`, `worker_id != user.id`)
- ②에서 **상태 전이와 입력값을 검사하는가**
- 실패는 전부 `raise AppError(코드, 메시지, HTTP상태)`다. `main.py`가 `{"error": {"code", "message"}}`로 바꿔 준다.

### 1.3 기반 파일

#### `main.py`
- `lifespan`: 시작할 때 SQLite면 테이블을 만들고, `SEED_ON_EMPTY`가 켜져 있으면 `seed_if_empty()`를 부른다. 운영(MySQL) 테이블은 Alembic이 만든다.
- 예외 처리기 3개: `AppError`(업무 오류), `RequestValidationError`(입력 형식 오류 → 422), `RateLimitExceeded`(→ 429).
- 라우터 4개를 `/api/v1` 아래에 붙인다. `/api/health`는 배포 확인용이다.

#### `config.py`
- `Settings`: 환경 변수 목록과 기본값. 기본값만으로 로컬에서 바로 돈다.
- `_require_real_secret_in_production`: 운영인데 `JWT_SECRET`이 기본값이거나 32자 미만이면 시작을 거부한다.

#### `db.py`
- `engine`, `SessionLocal`, `get_db()`(요청마다 세션을 열고 닫는 의존성).
- `utcnow()`: **DB에는 시각을 전부 UTC로, 시간대 정보 없이** 저장한다. 이 프로젝트의 시간 관련 버그는 대부분 이 규칙을 어길 때 생긴다.
- `PK`, `Timestamps`: 모델이 상속하는 공통 컬럼(`id`, `created_at`, `updated_at`).

#### `enums.py`
전부 문자열 열거형이다. 상태값이 궁금하면 여기서 찾는다. 프론트의 `labels.ts`와 이름이 1:1로 대응한다.

#### `models.py` — 테이블 23개

| 묶음 | 클래스 | 설명 |
|---|---|---|
| 계정·공통 | `User`, `Company`, `Notification`, `Announcement`, `File` | 네 역할 모두 `User` 한 테이블. `Company.manager_id`가 담당 매니저 |
| 이력서 | `WorkerProfile`, `Education`, `Career` | 근로자 1명당 프로필 1개. 구직 상태도 여기 |
| 채용 | `JobPosting`, `JobApplication` | 공고와 지원 |
| 재직 | `Employment`, `EmploymentContract`, `ResignationRequest` | 재직 1건당 계약 1건. **재직 상태 컬럼이 없다** (`domain.py` 참고) |
| 근태·휴가 | `AttendanceRecord`, `LeaveGrant`, `LeaveRequest` | 재직 × 날짜당 근태 1행. 결근은 행이 없다 |
| 업무 | `Task`, `WorkLog`, `WorkLogEntry`, `WorkLogFile` | 일지 1건에 항목 여러 개. 항목이 업무에 연결될 수 있다 |
| 소통 | `CounselingReport`, `Message`, `MessageRecipient` | 쪽지 1건에 수신자 행 여러 개(읽음·삭제는 수신자별) |

거의 모든 업무 데이터가 `employment_id`를 갖는다. "이 데이터가 누구 것인가"는 `Employment`를 거쳐 `worker_id`와 `company_id`로 판단한다.

#### `domain.py` — 꼭 읽어야 하는 규칙

DB나 HTTP에 거의 의존하지 않는 순수 함수라서 `tests/test_domain.py`로 단위 테스트한다.

| 함수 | 하는 일 |
|---|---|
| `today_kst()` | 서버의 "오늘". 모든 날짜 판단은 한국 시간 기준 |
| `kst_to_utc_naive()`, `utc_naive_to_kst()` | KST ↔ DB 저장용 UTC 변환 |
| `employment_status(e, today)` | 시작일이 미래면 입사 예정, 종료일이 지났으면 퇴사, 아니면 재직중. **저장하지 않고 매번 계산** |
| `is_open_employment()`, `current_employment()` | 입사 예정·재직중인 재직 찾기 |
| `is_workday(contract, d)` | 계약의 근무 요일인지 |
| `absent_days()` | 출근 기록도 휴가도 없는 과거 근무일 = 결근 (계산) |
| `posting_open()` | 게시중이고 마감 예정일이 안 지난 공고인지 |
| `allowed_recipient_ids(sender)` | **쪽지를 보낼 수 있는 사람 목록.** 매니저는 전원, 근로자는 자기 기업 담당자와 담당 매니저, 기업 담당자는 자기 기업 근로자와 담당 매니저 |
| `can_send()` | 위 목록에 포함되는지 |
| `monthly_scheduled_hours()`, `hourly_wage()` | 주 소정근로시간 → 월 환산, 월급 → 시급 환산 |
| `recognition()` | **고용 인정 참고 판정.** 월 60시간 이상이면 인정(중증은 2배수), 중증이 60시간 미만이어도 유급 16일 이상이면 1배수, 그 외 제외 가능 |

스케줄러(배치)가 없다는 점이 이 설계의 핵심이다. 재직 상태, 결근, 공고 마감은 조회할 때 날짜로 계산한다.

#### `core.py`

| 이름 | 하는 일 |
|---|---|
| `AppError`, `not_found()`, `forbidden()` | 업무 오류. 메시지는 화면에 그대로 보인다 |
| `hash_pw()`, `check_pw()`, `make_token()` | bcrypt, JWT(HS256, 24시간) |
| `CurrentUser` | 요청한 사람(id, 역할, 기업, 데모 여부, 이름) |
| `get_current_user()` | 토큰을 풀고 계정·소속 기업이 활성인지 확인 |
| `require(*roles)` | **역할 제한.** 엔드포인트 권한은 전부 이것으로 건다 |
| `ser(obj, **extra)` | 모델의 컬럼을 camelCase JSON으로. `password_hash`는 뺀다 |
| `val()` | 날짜·시각·Decimal·Enum을 JSON 값으로. datetime은 끝에 `Z`를 붙인다 |
| `ok(data)` | `{"data": ...}` 포장 |
| `notify()` | 알림 행 추가 (커밋은 호출한 쪽에서) |
| `company_manager_ids()`, `company_cm_ids()` | 알림 받을 담당 매니저, 기업 담당자 찾기 |

#### `schemas.py`
`In` 하나뿐이다. 요청 본문 클래스가 전부 이것을 상속한다. camelCase로 받고, **정의하지 않은 필드가 오면 422**로 거부한다(`extra="forbid"`).

요청 본문 클래스(`LeaveIn`, `TaskIn` …)는 따로 모아 두지 않고 **쓰는 엔드포인트 바로 위**에 있다.

#### `storage.py`
- `s3()`: boto3 클라이언트. 실제 AWS면 리전 주소(`https://s3.{리전}.amazonaws.com`)를 직접 지정한다. 지정하지 않으면 사전 서명 URL이 전역 주소로 만들어져 us-east-1로 가고, 서울 리전 버킷에서는 400이 난다. S3 호환 서버(`S3_ENDPOINT`, moto)면 그 주소에 경로 방식으로 붙는다.
- `ALLOWED`: 용도별 허용 확장자·MIME·크기.
- `save_upload()`: 확장자와 MIME 검사 → 크기 제한까지만 읽기 → `store_file()`.
- `store_file()`: S3 또는 로컬 폴더에 쓰고 `File` 행 생성.
- `download_url()`: S3면 10분짜리 사전 서명 URL, 로컬이면 서명이 붙은 `/files/{id}/content` 주소.

#### `seed.py`
- `reset_and_seed()`: 모든 테이블을 비우고 **오늘 기준 최근 3개월** 데이터를 만든다. 날짜가 상대적이라 언제 실행해도 같은 모양이다.
- `rnd(*key)`: 해시로 만든 가짜 난수. 실행할 때마다 결과가 같다.
- `seed_if_empty()`: 사용자가 한 명도 없을 때만 시드.
- 테스트가 이 데이터에 기대므로("김민지", "이수진" 등) 시드를 바꾸면 테스트도 확인한다.

### 1.4 라우터

파일마다 `# ---------------- 제목 ----------------` 주석으로 구역이 나뉜다. 구역 안의 순서는 대체로 **출력 함수(`xxx_out`) → 조회 → 요청 본문 클래스 → 변경**이다.

#### `routers/common.py` — 인증, 알림, 공지, 시스템관리

| 구역 | 주요 함수 | 설명 |
|---|---|---|
| AUTH | `login`, `demo_login`, `me`, `update_me`, `change_pw` | 데모 로그인은 역할만 받아 그 역할의 데모 계정으로 토큰 발급 |
| | `unread` | 미읽음 알림·쪽지 수. 프론트가 10초마다 호출 |
| NOTI | `notifications`, `read_noti`, `read_all` | |
| ANNC | `announcements` 외 | `AUD`가 역할별로 볼 수 있는 공개 범위 |
| SYSM | `sys_dashboard`, `demo_reset` | 초기화는 `reset_and_seed()` 호출 |
| | `companies`, `create_company`, `update_company` | `_check_manager`: 담당 매니저는 활성 VM만 |
| | `users`, `create_user`, `update_user` | `_check_password`(8자), `_check_company`. 데모 계정은 비활성화·비밀번호 변경 불가 |

#### `routers/hiring.py` — 채용에서 퇴사까지

| 구역 | 주요 함수 | 설명 |
|---|---|---|
| RESUME | `resume_out`, `can_view_resume`, `save_resume` | 열람 권한: 본인, 매니저, 그리고 재직했거나 자기 공고에 지원한 근로자의 기업 담당자 |
| | `upload_photo`, `set_seeking`, `seekers`, `workers` | `set_seeking`: 재직 중이면 등록 불가, 진행 중 지원이 있으면 해제 불가 |
| POSTINGS | `posting_out`, `get_posting`, `list_postings` | `get_posting`이 기업 범위와 근로자 공개 범위를 검사 |
| | `create_posting`, `update_posting`, `delete_posting` | 게시중에는 마감일·모집 인원만 수정 |
| | `submit_posting`, `approve_posting`, `publish_posting`, `reject_posting`, `close_posting` | `_transition()`이 상태 전이 검사. 기업 공고는 승인 필요, 매니저 공고는 즉시 게시 |
| APPLICATIONS | `apply`, `cancel_app` | 구직 미등록이면 409 `NOT_SEEKING` → 화면이 "등록하고 지원"을 묻는다 |
| | `document_result`, `interview`, `final_result` | `_progress()`가 단계 검사와 알림을 한 번에 처리 |
| | `hire` | **가장 중요한 함수.** 재직 + 계약(공고 조건 복사) 생성, 구직 해제, 다른 진행 중 지원 취소 |
| EMPLOYMENTS | `emp_out`, `get_emp`, `list_emps`, `update_contract` | `emp_out`이 계산한 `status`를 붙여 준다 |
| RESIGNATIONS | `request_resign`, `approve_resign`, `reject_resign` | 승인하면 `employment.end_date`가 정해지고, 그날이 지나면 계산상 퇴사 |

상태 흐름:

```
공고  DRAFT → PENDING_APPROVAL → PUBLISHED → CLOSED
                      └→ REJECTED → (수정 후 다시 요청)
지원  APPLIED → DOCUMENT_PASSED → INTERVIEW_SCHEDULED → PASSED → HIRED
          └→ DOCUMENT_FAILED            └→ FAILED        (어느 단계든 CANCELLED)
```

#### `routers/work.py` — 매일의 업무 (가장 크다)

| 구역 | 주요 함수 | 설명 |
|---|---|---|
| 공통 | `month_range`, `my_emp`, `latest_emp`, `scoped_emps` | `month_range`가 `YYYY-MM` 검증. `scoped_emps`가 기업 담당자를 자기 기업으로 제한 |
| ATTENDANCE | `today_summary` | 근로자 홈 한 화면에 필요한 것을 한 번에 |
| | `check_in`, `check_out` | `late_minutes`, `early_minutes`로 지각·조퇴 판정 |
| | `att_reason` | 당일 지각·조퇴 사유 |
| | `month_days` | **한 달 일자별 근태 + 집계.** 근태 화면, 엑셀, 고용 리포트가 모두 이것을 쓴다 |
| | `correct` | 기업 담당자의 정정. 비운 시각은 기존 값 유지 |
| | `attendance_xlsx`, `xlsx_response`, `fmt_kst` | 엑셀. 시각은 `fmt_kst`로 KST 변환 |
| LEAVES | `leave_balance` | 부여 − 승인 사용 = 잔여. 승인 대기분은 `pending`으로 따로 |
| | `request_leave`, `approve_leave`, `reject_leave`, `cancel_leave`, `grant` | 신청 때 중복·잔여 검사, 승인 때 다시 검사 |
| TASKS | `TASK_FLOW`, `_move`, `get_task`, `ensure_working` | 상태 전이표. 근로자는 재직중일 때만 상태 변경 |
| | `create_task`, `update_task`, `start_task`, `complete_task`, `cancel_task`, `reopen_task` | |
| WORK LOGS | `_my_log`, `save_log`, `submit_log` | 저장은 항목을 통째로 교체. 제출된 일지를 고치면 `recalc_task_minutes`로 업무 누적 시간 재계산 |
| | `list_logs`, `missing_logs`, `month_stats`, `logs_xlsx` | |
| | `confirm_log`, `return_log`, `unconfirm_log` | `_review()`가 공통 처리 |
| FILES | `file_url`, `file_content` | 파일이 어디에 붙었는지(일지 산출물, 증명사진)에 따라 권한 검사 |

상태 흐름:

```
업무  ASSIGNED → IN_PROGRESS → COMPLETED ⇄ (재오픈) IN_PROGRESS      어디서든 → CANCELLED
일지  DRAFT → SUBMITTED → CONFIRMED ⇄ (확인 취소) SUBMITTED
                 └→ RETURNED → SUBMITTED
```

#### `routers/manage.py` — 상담, 쪽지, 리포트, 대시보드

| 구역 | 주요 함수 | 설명 |
|---|---|---|
| COUNSELING | `list_cnsl`, `create_cnsl`, `update_cnsl`, `delete_cnsl` | 매니저 전용. 기업 담당자에게는 403 |
| MESSAGES | `recipients` | 쪽지 쓰기 화면의 대상 목록. `allowed_recipient_ids` 사용 |
| | `expand_audience`, `send` | 단체 발송 대상을 사용자 id로 펼친 뒤 **목록과 같은 규칙으로 다시 검사** |
| | `readable_message`, `message` | 보냈거나 받은 쪽지만 읽기. 답장의 원문도 같은 검사 |
| | `inbox`, `sent`, `delete_message` | 삭제는 받은 사람·보낸 사람 각자 숨김 |
| EMPLOYMENT REPORT | `months_between`, `validate_period` | 기간 검증(형식, 최대 12개월, 미래 불가) |
| | `worker_month` | **근로자 1명 × 1개월 리포트.** 근태·휴가·일지·업무를 모아 판정까지. 가장 긴 함수 |
| | `build_report` | 기업 전체 × 여러 달로 묶고 월별 요약 계산 |
| | `employment_report`, `report_warnings`, `employment_xlsx` | 화면용 JSON, 데이터 경고 목록, 엑셀 3시트 |
| DASHBOARD | `dashboard` | 기업 담당자와 매니저가 같은 함수, 범위만 다르다 |

### 1.5 테스트

| 파일 | 내용 |
|---|---|
| `conftest.py` | 테스트용 DB(기본 SQLite, 통합 테스트는 MySQL)에 시드를 넣고 `TestClient` 하나를 세션 전체에서 공유. `login(client, role)`이 데모 로그인 헤더를 준다 |
| `test_domain.py` | 판정·환산 함수의 경계값 |
| `test_api.py` | 역할별 로그인, 쪽지 대상 제한, 리포트, 하루 업무 흐름, 채용 흐름 |
| `test_more.py` | 사진 업로드, 비활성 기업 로그인 차단, 필터 |
| `test_regressions.py` | 검수에서 찾은 버그마다 1개씩. **무엇이 문제였는지 보려면 이 파일이 가장 빠르다** |
| `test_s3_integration.py` | S3 호환 서버(`S3_TEST_ENDPOINT`, CI) 또는 실제 버킷(`S3_TEST_BUCKET`, `compose.s3.yaml`의 `s3-check`)이 있을 때만 실행. 올리기·내려받기·삭제 확인. 실제 AWS 키에는 `s3:ListBucket`이 없어 없는 객체도 403으로 오므로, 실제 버킷에서는 403을 '객체 없음'으로 본다 |
| `test_live_api.py` | 실행 중인 API 서버에 HTTP로 요청. 주소가 있을 때만 실행 (`LIVE_API_URL`) |

Docker만으로 돌린다. 실패하면 종료 코드가 0이 아니다.

유닛 테스트(ruff + pytest, 컨테이너 안의 SQLite. 위 두 통합 테스트 파일은 건너뛴다):

```bash
docker compose run --rm --build api-test
```

백엔드와 프론트(tsc + vitest) 유닛 테스트를 한 번에:

```bash
docker compose up --build --abort-on-container-failure api-test web-test
```

통합 테스트. 일회용 MySQL, S3 호환 서버(moto), 운영 이미지로 띄운 API를 먼저 올리고, 마이그레이션 적용·검사 뒤 같은 테스트 전체를 MySQL에서 돌린다. `conftest.py`가 `DATABASE_URL` 환경 변수를 그대로 쓰므로 테스트 코드는 같다:

```bash
docker compose run --rm --build integration-test
```

끝나면 `docker compose --profile test down`으로 남은 테스트 컨테이너를 내린다(개발 서버도 함께 내려간다. 데이터는 유지).

테스트끼리 DB를 공유하므로 앞 테스트가 바꾼 데이터가 뒤에 영향을 준다. 새 테스트는 다른 테스트가 건드리지 않는 날짜·대상을 고른다.

### 1.6 백엔드 검수 체크리스트

1. 엔드포인트의 `require(...)` 역할이 요구기능의 권한표와 같은가
2. 대상을 id로 받는 함수가 **소유 범위**를 검사하는가 (`get_task`, `get_log`, `get_emp`, `get_posting`, `get_app`, `_get_leave`)
3. 상태를 바꾸는 함수가 **현재 상태**를 검사하는가 (`_move`, `_transition`, `_progress`, `_review`)
4. 날짜 비교에 `today_kst()`를, 시각 저장에 `utcnow()`를, 시각 표시에 `utc_naive_to_kst()`를 쓰는가
5. 사용자가 넣는 숫자·날짜·문자열에 범위 검사가 있는가
6. 목록 조회가 근로자 수 × 월 수만큼 쿼리를 도는 곳(`worker_month`, `dashboard`)은 데이터가 늘면 느려진다는 점을 감안했는가

---

## 2. 프론트엔드

### 2.1 읽는 순서

| 순서 | 파일 | 줄 수 | 여기서 얻는 것 |
|---|---|---|---|
| 1 | `main.tsx` | 75 | 진입점, 역할별 경로, 테마 결정 |
| 2 | `auth.tsx` | 34 | 로그인 상태가 어디에 있는지 |
| 3 | `api.ts` | 55 | 서버를 어떻게 부르는지 |
| 4 | `ui.tsx` | 255 | 모든 화면이 쓰는 부품과 훅 |
| 5 | `labels.ts`, `theme.ts` | 120 | 표기와 색 |
| 6 | `pages/mobile/index.tsx` | 721 | 근로자 화면 |
| 7 | `pages/admin/index.tsx` | 989 | 기업 담당자·매니저 화면 |
| 8 | `shared.tsx`, `pages/system.tsx`, `pages/Landing.tsx` | 460 | 쪽지·알림, 시스템관리, 랜딩 |

1~5번(약 540줄)을 읽으면 화면 파일은 어느 컴포넌트든 바로 읽힌다.

### 2.2 화면 하나가 동작하는 방식

모든 화면이 같은 모양이다. 근로자 "휴가" 화면(`pages/mobile/index.tsx`의 `Leaves`)을 줄이면 이렇다.

```tsx
function Leaves() {
  const q = useQ<any>(['my-leaves'], '/leaves/me')          // ① 조회
  const a = useAct()                                         // ② 변경 요청 도구
  const [f, setF] = useState({ leaveType: 'ANNUAL', ... })   // ③ 폼 상태
  return (
    <Box>
      <PageTitle>휴가</PageTitle>
      <Loading q={q} />                                      // ④ 불러오는 중·오류 표시
      <Button onClick={() => a.run(() => post('/leaves', f), '휴가를 신청했습니다.')}>신청하기</Button>
      <Status msg={a.msg} />                                 // ⑤ 결과 문구
      {q.data?.requests?.map(...)}                           // ⑥ 목록
    </Box>
  )
}
```

- `useQ(키, 주소, 파라미터)`: 서버에서 가져온다. `q.data`에 응답의 `data`가 들어 있다.
- `a.run(요청, 성공 문구)`: 요청을 보내고, 성공하면 **모든 조회를 다시 불러오고** 문구를 남긴다. 실패하면 서버의 오류 메시지를 남긴다.
- 그래서 화면 코드에는 "저장 후 목록 갱신" 같은 코드가 없다. `a.run`만 부르면 된다.
- 결과는 자동으로 사라지는 토스트가 아니라 `<Status>` 문구로 남는다(스크린리더 사용자를 위한 결정).

화면에서 버튼의 동작을 추적하려면: 버튼의 `onClick` → `post('/주소')` → 백엔드에서 그 주소를 검색 → 엔드포인트 함수.

### 2.3 기반 파일

#### `main.tsx`
- `Themed`: 현재 경로로 영역(`/m`이면 worker, 아니면 admin)과 밝기를 정해 테마를 만든다. 랜딩은 항상 밝은 테마.
- `RequireRole`: 로그인하지 않았으면 랜딩으로, 역할이 다르면 자기 홈으로 보낸다. **화면 접근 제한은 편의일 뿐이고 실제 권한은 서버가 막는다.**
- `DemoEntry`: `/demo/worker` 같은 주소로 들어오면 바로 데모 로그인.
- 역할 영역 3개는 `lazy()`로 나눠 받는다.

#### `auth.tsx`
- `AuthProvider`: `me`(현재 사용자)를 보관. `demo()`, `login()`, `logout()`, `reload()` 제공.
- 토큰은 `localStorage`의 `myvdream.token`.
- `session` 카운터: 역할을 바꾼 직후 이전 계정의 응답이 늦게 도착해도 덮어쓰지 않게 한다.
- `homeOf(role)`: 역할별 첫 화면 주소.

#### `api.ts`
- `api`: axios 인스턴스. 요청마다 토큰을 붙이고, 401이 오면 토큰을 지우고 랜딩으로 보낸다.
- `get`, `post`, `put`, `del`: 응답의 `data.data`만 꺼내 준다.
- `errMsg(e)`: 서버 오류 메시지 꺼내기.
- `download()`: 엑셀 등 파일 받기. `openFile()`: 첨부 파일을 새 창으로.

#### `labels.ts`
- `L`: 코드 → 한국어 사전. `lb(code)`로 쓴다.
- `lbIn(영역, code)`: 같은 코드가 영역마다 뜻이 다를 때 쓴다. `NORMAL`은 근태에서 "정상", 우선순위에서 "보통"이다. 영역은 `priority`, `employment`, `educationType`, `educationStatus`.
- `tone(code)`: 상태 칩 색(success, warning, error, info).
- `kst()`, `kstTime()`, `ymd()`, `ym()`, `monthsAgo()`, `hm()`, `daysKo()`: 날짜·시간·요일 표시. **화면의 "오늘"도 한국 시간 기준**이다.

새 상태 코드를 백엔드 `enums.py`에 추가하면 여기 `L`에도 추가해야 화면에 한국어로 나온다.

#### `theme.ts`
- `tokens`: 브랜드 색. 색을 직접 쓰지 않고 여기서 가져온다.
- `makeTheme(area, mode)`: 근로자 영역은 민트·큰 글씨(18px)·큰 버튼, 관리 영역은 바이올렛·16px.

#### `ui.tsx` — 공용 부품

| 이름 | 하는 일 |
|---|---|
| `useQ`, `useAct` | 조회, 변경 (2.2 참고) |
| `PageTitle` | 화면 제목(h1). 화면이 바뀌면 제목으로 포커스를 옮긴다 |
| `Section`, `Stat` | 카드 구역, 숫자 카드 |
| `Loading`, `Empty`, `Status` | 불러오는 중·오류, 빈 목록, 결과 문구 |
| `StatusChip` | 상태 표시. 색과 함께 반드시 글자를 쓴다 |
| `DataTable` | 표. `cols`에 열 제목과 그리는 함수를 준다. `onRow`를 주면 행을 눌러 이동 |
| `PromptDialog` | 사유 입력 대화상자 |
| `UnreadBadges` | 상단 쪽지·알림 배지. 10초마다 갱신 |
| `RoleSwitcher`, `ThemeToggle` | 데모 계정의 역할 전환, 밝기 전환 |
| `PhoneFrame` | 데스크톱에서 근로자 화면을 휴대폰 틀 안에 보여 준다. 폭 600px 미만이거나 새 창이면 틀 없이 전체 화면 |
| `WorkDaysField` | 근무 요일 선택 버튼 |
| `BackLink` | 뒤로 |

#### `shared.tsx`
`MessagesPage`, `MessageDetail`, `MessageCompose`, `NotificationsPage`, `NoticesPage`. 세 영역이 `base`(`/m`, `/admin`, `/system`)만 바꿔 같이 쓴다. 쪽지 쓰기의 받는 사람 목록은 서버가 준 것만 보여 준다.

### 2.4 화면 파일

각 파일 **맨 아래의 `Routes`**가 "주소 → 컴포넌트" 목차다. 거기서 시작해 위로 올라가며 찾는다.

#### `pages/mobile/index.tsx` — 근로자 (`/m`)

| 주소 | 컴포넌트 | 설명 |
|---|---|---|
| `/m` | `Home`, `ReasonDialog` | 출근·퇴근 버튼, 오늘 할 일, 일지 상태 |
| `/m/tasks`, `/m/tasks/:id` | `Tasks`, `TaskDetail` | 시작·완료·되돌리기 |
| `/m/log` | `WorkLog` | 항목 편집, 임시저장, 제출, 파일 첨부, 월별 기록 |
| `/m/attendance` | `Attendance` | 월별 근태 |
| `/m/more` | `More` | 나머지 메뉴 목록 (`MORE` 배열) |
| `/m/more/resume` | `Resume`, `ResumeEditor`, `RowsEditor`, `PhotoField` | 이력서와 구직 등록 |
| `/m/more/jobs`, `…/jobs/:id` | `Jobs`, `JobDetail` | 공고 목록·지원 |
| `/m/more/applications` | `Applications` | 지원 현황 |
| `/m/more/leaves` | `Leaves` | 휴가 신청 |
| `/m/more/contract` | `Contract` | 근로계약 조회 |
| `/m/more/resign` | `Resign` | 퇴사 신청 |
| `/m/more/me` | `MyInfo`, `PasswordForm` | 내 정보 |

`MobileLayout`이 상단 바·본문·하단 메뉴(`TABS`)를 배치한다. `ResumeEditor`와 `MyInfo`는 관리 화면에서도 가져다 쓴다.

#### `pages/admin/index.tsx` — 기업 담당자·매니저 (`/admin`)

두 역할이 같은 화면을 쓰고, 컴포넌트 안에서 `isVM`, `isCM`으로 버튼과 열을 가른다. 메뉴는 `CM_MENU`, `VM_MENU`가 정한다.

| 주소 | 컴포넌트 | 역할 | 설명 |
|---|---|---|---|
| `/admin` | `Dashboard` | 둘 다 | 요약 숫자, 오늘 근무 현황 |
| `workers`, `workers/:id` | `Workers`, `WorkerDetail`, `ContractForm`, `ResumeView` | 둘 다 | 상세는 계약·이력서·(매니저만) 상담 이력 탭 |
| `seekers`, `resume/:id` | `Seekers`, `ResumePage` | 매니저 | 구직자, 이력서 대리 작성 |
| `companies` | `Companies` | 매니저 | |
| `postings…` | `Postings`, `PostingForm`, `PostingDetail`, `ApplicationActions` | 둘 다 | `ApplicationActions`가 지원자 단계별 버튼 |
| `attendance` | `Attendance` | 둘 다 | 정정은 기업 담당자만 |
| `leaves` | `Leaves` | 둘 다 | 승인·반려는 기업 담당자만 |
| `tasks`, `tasks/:id` | `Tasks`, `TaskDetail` | 둘 다 | 배정·수정·취소는 기업 담당자만 |
| `work-logs…` | `WorkLogs`, `WorkLogDetail` | 둘 다 | 목록·통계 그래프·미제출 탭 |
| `counseling` | `CounselingList` | 매니저 | 근로자 상세의 탭에서도 같은 컴포넌트 |
| `resignations` | `Resignations` | 둘 다 | 승인은 매니저, 기업은 통보만 조회 |
| `reports/employment`, `…/print` | `Report`, `ReportPrint` | 기업 담당자 | 인쇄 화면은 레이아웃 없이 A4 전용 |

`AdminLayout`(상단 바 + 왼쪽 메뉴)과 `GuideCard`(둘러보기 안내)는 시스템관리자 화면도 같이 쓴다.

#### `pages/system.tsx` — 시스템관리자 (`/system`)
`SysDashboard`(데모 초기화 버튼 포함), `SysCompanies`, `SysUsers`, `SysAnnouncements`. 대화상자 하나로 등록과 수정을 겸한다(`f.id`가 있으면 수정).

#### `pages/Landing.tsx`
역할 카드(`ROLES`), 해결하는 문제(`PROBLEMS`), 기술 스택(`STACK`), 확장 계획(`ROADMAP`), 아이디 로그인. `VITE_GITHUB_URL`이 있을 때만 GitHub 링크를 보여 준다.

### 2.5 타입

- `api-schema.d.ts`는 `bash scripts/generate-types.sh`가 백엔드 OpenAPI에서 만든다(컨테이너에서 실행. Docker만 있으면 된다). 백엔드의 요청 본문 클래스를 바꾸면 다시 실행한다. CI가 생성 결과와 커밋된 파일이 같은지 검사한다.
- `api-types.ts`가 그중 몇 개를 꺼내 쓴다.
- **응답 데이터는 대부분 `any`다.** 백엔드가 응답을 dict로 돌려줘 스키마가 없기 때문이다. 화면에서 `r.workerName`처럼 쓰는 필드명은 백엔드의 `xxx_out` 함수와 맞춰 봐야 한다.

### 2.6 테스트

`ui.test.tsx` 하나다. 라벨, 영역별 라벨, 시각 변환, 상태 칩, 휴대폰 틀을 확인한다.

tsc와 vitest를 컨테이너에서 돌린다:

```bash
docker compose run --rm --build web-test
```

### 2.7 프론트 검수 체크리스트

1. 버튼이 부르는 주소·본문 필드가 백엔드 엔드포인트와 맞는가
2. 역할에 따라 숨긴 버튼을 서버도 막는가 (화면만 숨기면 안 된다)
3. 상태 코드가 한국어로 나오는가. 같은 코드가 다른 뜻이면 `lbIn`을 썼는가
4. 시각을 `kst()`로, 오늘을 `ymd()`로 구하는가 (`new Date()`를 직접 자르지 않는가)
5. 불러오는 중·빈 목록·오류일 때 화면이 비지 않는가 (`Loading`, `Empty`, `Status`)
6. 어두운 테마와 휴대폰 폭(375px)에서 글자가 읽히고 하단 메뉴가 보이는가

---

## 3. 기능 하나를 끝까지 따라가 보기

"근로자가 업무일지를 제출하고 기업 담당자가 확인한다"를 예로 든다. 다른 기능도 같은 방법으로 추적한다.

| 단계 | 화면 (프론트) | 호출 | 처리 (백엔드 `work.py`) |
|---|---|---|---|
| 1 | `mobile` `WorkLog` 열기 | `GET /work-logs/me/{날짜}` | `my_log`: 일지와 선택 가능한 업무 목록 |
| 2 | 항목 입력 후 "제출하기" → `save()` | `PUT /work-logs/me/{날짜}` | `save_log`: 항목 교체. 없으면 `_my_log`가 일지 생성 |
| 3 | 이어서 `submit()` | `POST /work-logs/me/{날짜}/submit` | `submit_log`: 상태 SUBMITTED, 합계 계산, `recalc_task_minutes`, 기업 담당자에게 `notify` |
| 4 | 담당자 상단 종 배지 증가 | `GET /me/unread-counts` (10초마다) | `common.py` `unread` |
| 5 | `admin` `WorkLogs` 목록 → 행 클릭 | `GET /work-logs`, `GET /work-logs/{id}` | `list_logs`, `log_detail` → `get_log`가 자기 기업 것인지 검사 |
| 6 | `WorkLogDetail` "확인" | `POST /work-logs/{id}/confirm` | `confirm_log` → `_review`: SUBMITTED일 때만, 근로자에게 `notify` |
| 7 | 근로자가 다시 열면 수정 불가 | - | `save_log`가 CONFIRMED면 `WORK_LOG_ALREADY_CONFIRMED` |
| 8 | 고용 리포트에 반영 | `GET /reports/employment` | `manage.py` `worker_month`가 제출·확인 일수와 기록 시간 집계 |

---

## 4. 무엇을 찾을 때 어디를 보나

| 찾는 것 | 위치 |
|---|---|
| 어떤 API가 있나 | `http://localhost:8000/api/docs` 또는 라우터 파일에서 `@router` 검색 |
| 이 주소는 누가 부를 수 있나 | 엔드포인트의 `require(...)` |
| 이 상태값은 무슨 뜻인가 | `enums.py`, 한국어는 `labels.ts` |
| 이 화면은 어느 컴포넌트인가 | 해당 `pages/*` 파일 맨 아래 `Routes` |
| 이 버튼은 무엇을 부르나 | 컴포넌트의 `a.run(() => post(...))` |
| 오류 문구는 어디서 나오나 | 문구로 백엔드 전체 검색 (`AppError`) |
| 지각·결근은 어떻게 정해지나 | `work.py` `late_minutes`, `domain.py` `absent_days` |
| 연차 잔여 계산 | `work.py` `leave_balance` |
| 쪽지를 누구에게 보낼 수 있나 | `domain.py` `allowed_recipient_ids` |
| 고용 인정 판정 | `domain.py` `recognition`, 숫자 모으기는 `manage.py` `worker_month` |
| 데모 데이터 내용 | `seed.py` |
| 환경 변수 | `config.py`, 예시는 `.env.example` |
| 운영 구성 | `deploy/docker-compose.yml`, `deploy/Caddyfile` |
| CI가 무엇을 검사하나 | `.github/workflows/ci.yml` |

## 5. 배포·CI 파일

| 파일 | 내용 |
|---|---|
| `apps/api/Dockerfile` | `uv.lock`대로 설치. 시작 명령: 마이그레이션 → 시드(비어 있을 때) → uvicorn 워커 2개. `test` 단계는 개발 의존성과 `tests/`를 더한 개발·테스트용 이미지(운영 이미지에는 미포함). 개발 서버, 유닛·통합 테스트가 이 단계를 쓴다 |
| `apps/web/Dockerfile` | 빌드 결과(dist)만 담고, 시작하면 공유 볼륨에 복사하고 끝난다. 서빙은 Caddy. `test` 단계는 tsc + vitest를 돌리고, 개발 서버(Vite)도 이 단계를 쓴다 |
| `compose.yaml` (루트) | 개발·테스트용. 개발 서버 `mysql`·`api`·`web`(소스 바인드 마운트, 핫리로드)과 `test` profile의 유닛 테스트 `api-test`·`web-test`, 통합 테스트 `integration-test`(+ `test-mysql`·`test-api`·`test-s3`) |
| `compose.prod.yaml` (루트) | 운영 구성의 로컬 실행용. 아래 운영 구성에 `docker-compose.local.yml`(8088 포트, 로컬 빌드)과 `local.env`를 얹어 불러온다 |
| `deploy/docker-compose.yml` | caddy, api, web-build, mysql |
| `deploy/Caddyfile` | `/api/*`는 api로, 나머지는 정적 파일(SPA라 없는 경로는 index.html) |
| `deploy/deploy.sh` | EC2에서 실행. 이미지 받고 재기동 |
| `.github/workflows/ci.yml` | 로컬과 같은 compose 명령을 쓴다. `api`(`api-test`), `web`(타입 생성물 일치, `web-test`), `integration`(`integration-test`, 운영 이미지 빌드) |
| `.githooks/pre-commit` | 커밋 전 ruff·tsc를 컨테이너에서 실행. `git config core.hooksPath .githooks`로 켠다 |
| `scripts/generate-types.sh`, `apps/api/export_openapi.py` | OpenAPI JSON과 프론트 타입 재생성 (컨테이너에서 실행) |
| `.github/workflows/deploy.yml` | main에 push되면 이미지를 GHCR에 올리고 SSH로 `deploy.sh` 실행, 헬스체크 |
| `apps/api/alembic/versions/` | 초기 스키마, 순환 FK(users ↔ companies), 업무 재오픈 사유 컬럼, 옛 지각·조퇴 알림 문구 고치기(분 → 시간·분, 데이터만 바꾼다). 모델을 바꾸면 마이그레이션을 추가한다 |

## 6. 알고 읽어야 할 한계

[06 구현 현황](06-unimplemented-features.md) 5장에 이유와 함께 적혀 있다. 읽다가 "왜 이렇게 했지" 싶은 곳은 대부분 여기에 해당한다.

- 백엔드가 서비스·스키마 계층 없이 라우터 파일 4개다. 응답 스키마가 없어 프론트 응답 타입이 `any`다.
- 목록에 페이지네이션이 없다(최신 100~300건 제한).
- 리포트와 대시보드가 근로자 × 월마다 조회한다.
- 화면 파일이 영역당 하나라 길다(`admin/index.tsx` 약 990줄).
- mypy 경고 65건, ESLint 미적용.
