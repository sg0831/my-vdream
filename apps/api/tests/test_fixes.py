"""2차 검수에서 고친 문제의 회귀 테스트: 파일 권한, 슈퍼관리자, 날짜·사유 검증, 반차 규칙, 시드 일관성."""
import io
from datetime import date, time, timedelta
from decimal import Decimal

from conftest import login, login_pw

from app import models as M
from app.db import SessionLocal
from app.domain import is_workday, kst_to_utc_naive, today_kst, utc_naive_to_kst
from app.enums import FilePurpose, LeaveType
from app.enums import TaskStatus as TS
from app.storage import store_file

API = "/api/v1"
PDF = b"%PDF-1.4\n%%EOF\n"


def next_weekday(start: date, weekday: int) -> date:
    return start + timedelta(days=(weekday - start.weekday()) % 7 or 7)


def worker_emp(db) -> M.Employment:
    u = db.query(M.User).filter_by(login_id="demo.worker").one()
    return db.query(M.Employment).filter_by(worker_id=u.id).order_by(M.Employment.start_date.desc()).first()


# ---------- 1. 파일: 다른 기업 파일을 받을 수 없다 ----------
def test_unlinked_file_only_for_uploader(client):
    with SessionLocal() as db:
        worker = db.query(M.User).filter_by(login_id="demo.worker").one()
        f = store_file(db, PDF, "orphan.pdf", "pdf", "application/pdf", FilePurpose.WORK_LOG_ATTACHMENT, worker.id)
        db.commit()
        fid = f.id
    other_cm = login_pw(client, "cm.kang", "demo1234!")  # (주)누리커머스 담당자
    for h in (other_cm, login(client, "COMPANY_MANAGER"), login(client, "VDREAM_MANAGER")):
        assert client.get(f"{API}/files/{fid}/url", headers=h).status_code == 403
    assert client.get(f"{API}/files/{fid}/url", headers=login(client, "WORKER")).status_code == 200


def test_other_company_cannot_download_work_log_file(client):
    with SessionLocal() as db:
        fid = db.query(M.WorkLogFile).first().file_id  # 시드 산출물은 (주)하늘데이터 근로자 업무일지에 붙어 있다
    assert client.get(f"{API}/files/{fid}/url", headers=login_pw(client, "cm.kang", "demo1234!")).status_code == 403
    assert client.get(f"{API}/files/{fid}/url", headers=login(client, "COMPANY_MANAGER")).status_code == 200


def test_deleting_log_file_removes_file(client):
    wk = login(client, "WORKER")
    with SessionLocal() as db:
        e = worker_emp(db)
        w = db.query(M.WorkLog).filter(M.WorkLog.employment_id == e.id, M.WorkLog.status != "CONFIRMED").order_by(M.WorkLog.work_date.desc()).first()
        d = w.work_date.isoformat()
    up = client.post(f"{API}/work-logs/me/{d}/files", headers=wk, files={"file": ("결과.pdf", io.BytesIO(PDF), "application/pdf")})
    assert up.status_code == 200, up.text
    fid = up.json()["data"]["files"][-1]["id"]
    assert client.delete(f"{API}/work-logs/me/{d}/files/{fid}", headers=wk).status_code == 200
    with SessionLocal() as db:
        assert db.get(M.File, fid) is None
    assert client.get(f"{API}/files/{fid}/url", headers=wk).status_code == 404


def test_upload_checks_file_content(client):
    wk = login(client, "WORKER")
    me = client.get(f"{API}/auth/me", headers=wk).json()["data"]
    r = client.post(f"{API}/resumes/{me['id']}/photo", headers=wk, files={"file": ("me.png", io.BytesIO(b"<html><script>"), "image/png")})
    assert r.status_code == 400 and r.json()["error"]["code"] == "FILE_TYPE_NOT_ALLOWED"


def test_photo_replace_removes_old_file(client):
    wk = login(client, "WORKER")
    me = client.get(f"{API}/auth/me", headers=wk).json()["data"]
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 16
    first = client.post(f"{API}/resumes/{me['id']}/photo", headers=wk, files={"file": ("a.png", io.BytesIO(png), "image/png")}).json()["data"]["photoFileId"]
    second = client.post(f"{API}/resumes/{me['id']}/photo", headers=wk, files={"file": ("b.png", io.BytesIO(png), "image/png")}).json()["data"]["photoFileId"]
    assert first != second
    with SessionLocal() as db:
        assert db.get(M.File, first) is None and db.get(M.File, second) is not None


# ---------- 2. 시스템관리자: 슈퍼관리자만 다른 SA를 바꾼다 ----------
def _sa_body(u: dict, **kw) -> dict:
    return {"loginId": u["loginId"], "name": u["name"], "role": "SYSTEM_ADMIN", "phone": u.get("phone"), "email": u.get("email"), "status": "ACTIVE"} | kw


def test_demo_admin_cannot_take_over_other_admins(client):
    demo = login(client, "SYSTEM_ADMIN")
    users = client.get(f"{API}/users?role=SYSTEM_ADMIN", headers=demo).json()["data"]
    root = next(u for u in users if u["loginId"] == "root.admin")
    assert root["isSuperAdmin"] and not next(u for u in users if u["loginId"] == "demo.admin")["isSuperAdmin"]
    r = client.put(f"{API}/users/{root['id']}", headers=demo, json=_sa_body(root, password="hijacked-pw-1"))
    assert r.status_code == 403 and r.json()["error"]["code"] == "SUPER_ADMIN_ONLY"
    assert client.put(f"{API}/users/{root['id']}", headers=demo, json=_sa_body(root, status="INACTIVE")).status_code == 403
    # 슈퍼관리자 아이디를 미리 선점할 수도 없다
    assert client.post(f"{API}/users", headers=demo, json={"loginId": "root.admin", "name": "x", "role": "SYSTEM_ADMIN", "password": "longenough1"}).status_code == 400
    # 데모 SA가 만든 다른 SA도 데모 SA는 바꿀 수 없다
    new = client.post(f"{API}/users", headers=demo, json={"loginId": "sa.second", "name": "둘째", "role": "SYSTEM_ADMIN", "password": "second-pw-1"}).json()["data"]
    assert client.put(f"{API}/users/{new['id']}", headers=demo, json=_sa_body(new, password="hijacked-pw-1")).status_code == 403
    login_pw(client, "root.admin", "root-admin-pw-1")  # 비밀번호가 그대로다


def test_admin_can_manage_own_account_and_super_admin_all(client):
    second = login_pw(client, "sa.second", "second-pw-1")
    me = client.get(f"{API}/auth/me", headers=second).json()["data"]
    assert not me["isSuperAdmin"]
    assert client.put(f"{API}/users/{me['id']}", headers=second, json=_sa_body(me, password="second-pw-2")).status_code == 200
    root = login_pw(client, "root.admin", "root-admin-pw-1")
    assert client.get(f"{API}/auth/me", headers=root).json()["data"]["isSuperAdmin"]
    assert client.put(f"{API}/users/{me['id']}", headers=root, json=_sa_body(me, password="second-pw-3")).status_code == 200
    assert client.put(f"{API}/users/{me['id']}", headers=root, json=_sa_body(me, status="INACTIVE")).status_code == 200
    assert client.post(f"{API}/auth/login", json={"loginId": "sa.second", "password": "second-pw-3"}).status_code == 403
    root_me = client.get(f"{API}/auth/me", headers=root).json()["data"]
    r = client.put(f"{API}/users/{root_me['id']}", headers=root, json=_sa_body(root_me, status="INACTIVE"))
    assert r.status_code == 403 and r.json()["error"]["code"] == "SUPER_ADMIN_PROTECTED"


# ---------- 3. 출근일: 과거 날짜 금지 ----------
def test_hire_and_start_date_change_reject_past_dates(client):
    vm = login(client, "VDREAM_MANAGER")
    yesterday = (today_kst() - timedelta(days=1)).isoformat()
    with SessionLocal() as db:
        hired = db.query(M.JobApplication).filter_by(status="HIRED").filter(M.JobApplication.employment_id.isnot(None)).all()
        pending = next(a.id for a in hired if db.get(M.Employment, a.employment_id).start_date > today_kst())  # test_api가 2099-01-02로 확정한 지원
        applied = db.query(M.JobApplication).filter_by(status="APPLIED").first().id
    for aid in (pending, applied):
        r = client.post(f"{API}/applications/{aid}/hire", headers=vm, json={"startDate": yesterday})
        assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_DATE"
    assert client.post(f"{API}/applications/{pending}/hire", headers=vm, json={"startDate": (today_kst() + timedelta(days=1)).isoformat()}).status_code == 200
    assert client.post(f"{API}/applications/{pending}/hire", headers=vm, json={"startDate": "2099-01-02"}).status_code == 200


# ---------- 6. 반차 규칙 ----------
def test_half_day_only_on_future_workdays(client):
    wk = login(client, "WORKER")
    base = today_kst() + timedelta(days=30)
    sat, past = next_weekday(base, 5), today_kst() - timedelta(days=1)
    for d, code in ((sat, "NO_WORKDAY"), (past, "PAST_DATE")):
        r = client.post(f"{API}/leaves", headers=wk, json={"leaveType": "HALF_DAY_AM", "startDate": d.isoformat(), "endDate": d.isoformat()})
        assert r.status_code == 400 and r.json()["error"]["code"] == code
    tue = next_weekday(base, 1)
    ok = client.post(f"{API}/leaves", headers=wk, json={"leaveType": "HALF_DAY_AM", "startDate": tue.isoformat(), "endDate": tue.isoformat()})
    assert ok.status_code == 200, ok.text
    assert client.post(f"{API}/leaves/{ok.json()['data']['id']}/withdraw", headers=wk).status_code == 200


def test_half_day_approval_and_cancel_update_attendance(client):
    wk, cm = login(client, "WORKER"), login(client, "COMPANY_MANAGER")
    d = next_weekday(today_kst() + timedelta(days=45), 3)
    with SessionLocal() as db:  # 반차 승인 전에 그날 출근 기록이 이미 있는 경우
        rec = M.AttendanceRecord(employment_id=worker_emp(db).id, work_date=d, status="NORMAL", check_in_at=kst_to_utc_naive(d, time(9)))
        db.add(rec)
        db.commit()
        rid = rec.id
    lid = client.post(f"{API}/leaves", headers=wk, json={"leaveType": "HALF_DAY_PM", "startDate": d.isoformat(), "endDate": d.isoformat()}).json()["data"]["id"]
    assert client.post(f"{API}/leaves/{lid}/approve", headers=cm).status_code == 200
    with SessionLocal() as db:
        assert db.get(M.AttendanceRecord, rid).half_day_type.value == "PM"
    assert client.post(f"{API}/leaves/{lid}/cancel", headers=cm, json={"note": " "}).status_code == 400  # 사유 필수
    assert client.post(f"{API}/leaves/{lid}/cancel", headers=cm, json={"note": "일정 변경"}).status_code == 200
    with SessionLocal() as db:
        r = db.get(M.AttendanceRecord, rid)
        assert r.half_day_type is None
        db.delete(r)
        db.commit()


def test_seed_has_no_half_day_on_non_workday(client):
    with SessionLocal() as db:
        halves = db.query(M.LeaveRequest).filter(M.LeaveRequest.leave_type.in_([LeaveType.HALF_DAY_AM, LeaveType.HALF_DAY_PM])).all()
        assert halves
        assert all(is_workday(lv.employment.contract, lv.start_date) for lv in halves if lv.reason == "병원 정기 검진")


def test_seed_logs_only_tasks_in_progress_that_day(client):
    with SessionLocal() as db:
        for en, wd in db.query(M.WorkLogEntry, M.WorkLog.work_date).join(M.WorkLog).filter(M.WorkLogEntry.task_id.isnot(None)):
            t = db.get(M.Task, en.task_id)
            if t.title.startswith("테스트") or wd == today_kst():  # 다른 테스트가 오늘 쓴 일지
                continue
            assert t.status != TS.ASSIGNED, (t.title, wd)
            assert t.started_at and utc_naive_to_kst(t.started_at).date() <= wd, (t.title, wd)
            if t.status == TS.COMPLETED:
                assert utc_naive_to_kst(t.completed_at).date() >= wd, (t.title, wd)


# ---------- 기타 검증 ----------
def test_blank_or_invalid_inputs_are_rejected(client):
    cm, vm, sa = login(client, "COMPANY_MANAGER"), login(client, "VDREAM_MANAGER"), login(client, "SYSTEM_ADMIN")
    emp = next(e for e in client.get(f"{API}/employments", headers=cm).json()["data"] if e["workerName"] == "김민지")
    # 업무: 빈 제목, 지난 기한
    assert client.post(f"{API}/tasks", headers=cm, json={"employmentId": emp["id"], "title": "   "}).status_code == 400
    past = (today_kst() - timedelta(days=1)).isoformat()
    assert client.post(f"{API}/tasks", headers=cm, json={"employmentId": emp["id"], "title": "기한 테스트", "dueDate": past}).status_code == 400
    # 근로계약: 잘못된 근무 요일, 시간 역전
    contract = emp["contract"]
    body = {k: contract[k] for k in ("contractType", "startDate", "endDate", "workType", "workLocation", "jobDescription", "workDays", "workStartTime",
                                     "workEndTime", "breakMinutes", "weeklyWorkHours", "annualLeaveDays", "salaryType", "salaryAmount")}
    assert client.put(f"{API}/employments/{emp['id']}/contract", headers=cm, json=body | {"workDays": "FUNDAY"}).status_code == 400
    assert client.put(f"{API}/employments/{emp['id']}/contract", headers=cm, json=body | {"workEndTime": "08:00"}).status_code == 400
    # 공고: 빈 제목, 지난 출근 예정일
    posting = {"title": " ", "jobField": "DATA_LABELING", "mainDuties": "라벨링", "workStartTime": "09:00", "workEndTime": "18:00", "weeklyWorkHours": 40,
               "salaryType": "MONTHLY", "salaryAmount": 2_200_000, "expectedStartDate": (today_kst() + timedelta(days=30)).isoformat(), "contractType": "INDEFINITE"}
    assert client.post(f"{API}/job-postings", headers=cm, json=posting).status_code == 400
    assert client.post(f"{API}/job-postings", headers=cm, json=posting | {"title": "공고", "expectedStartDate": past}).status_code == 400
    # 기업: 중복 사업자등록번호
    r = client.post(f"{API}/companies", headers=sa, json={"name": "중복 기업", "businessRegistrationNo": "2148112345"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "DUPLICATE_BUSINESS_NO"
    # 상담: 미래 일시
    worker_id = client.get(f"{API}/auth/me", headers=login(client, "WORKER")).json()["data"]["id"]
    future = {"workerId": worker_id, "method": "PHONE", "counseledAt": f"{today_kst() + timedelta(days=2)}T10:00:00", "topic": "t", "content": "c", "conditionScore": 3}
    assert client.post(f"{API}/counseling", headers=vm, json=future).json()["error"]["code"] == "FUTURE_COUNSELING"


def test_reasons_must_not_be_blank(client):
    cm, vm = login(client, "COMPANY_MANAGER"), login(client, "VDREAM_MANAGER")
    sub = next(w for w in client.get(f"{API}/work-logs?status=SUBMITTED", headers=cm).json()["data"])
    assert client.post(f"{API}/work-logs/{sub['id']}/return", headers=cm, json={"comment": "   "}).status_code == 400
    resg = next(r for r in client.get(f"{API}/resignations", headers=vm).json()["data"] if r["status"] == "PENDING")
    assert client.post(f"{API}/resignations/{resg['id']}/reject", headers=vm, json={}).status_code == 400
    assert client.post(f"{API}/resignations/{resg['id']}/reject", headers=vm, json={"note": "  "}).status_code == 400
    past = (today_kst() - timedelta(days=1)).isoformat()
    assert client.post(f"{API}/resignations/{resg['id']}/approve", headers=vm, json={"confirmedDate": past}).status_code == 400


def test_counseling_date_filter_uses_kst(client):
    vm = login(client, "VDREAM_MANAGER")
    worker_id = client.get(f"{API}/auth/me", headers=login(client, "WORKER")).json()["data"]["id"]
    d = today_kst() - timedelta(days=3)
    body = {"workerId": worker_id, "method": "PHONE", "counseledAt": f"{d}T08:00:00+09:00", "topic": "아침 상담", "content": "내용", "conditionScore": 4}
    rid = client.post(f"{API}/counseling", headers=vm, json=body).json()["data"]["id"]
    same_day = client.get(f"{API}/counseling?from={d}&to={d}", headers=vm).json()["data"]
    prev_day = client.get(f"{API}/counseling?from={d - timedelta(days=1)}&to={d - timedelta(days=1)}", headers=vm).json()["data"]
    assert rid in {r["id"] for r in same_day} and rid not in {r["id"] for r in prev_day}
    client.delete(f"{API}/counseling/{rid}", headers=vm)


def test_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"


def test_leave_days_are_decimal_half(client):
    with SessionLocal() as db:
        assert all(lv.days == Decimal("0.5") for lv in db.query(M.LeaveRequest).filter(M.LeaveRequest.leave_type == LeaveType.HALF_DAY_PM))
