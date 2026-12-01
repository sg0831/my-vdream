"""검수에서 재현한 버그의 회귀 테스트."""
import io
from datetime import date, timedelta

import pytest
from conftest import login
from openpyxl import load_workbook

from app.config import DEV_JWT_SECRET, Settings
from app.domain import today_kst

API = "/api/v1"


def prev_month() -> str:
    return (today_kst().replace(day=1) - timedelta(days=1)).strftime("%Y-%m")


def demo_worker_employment(client, cm) -> dict:
    return next(b for b in client.get(f"{API}/leaves", headers=cm).json()["data"]["balances"] if b["workerName"] == "김민지")


@pytest.mark.parametrize("path", ["/attendance?month=abc", "/attendance?month=2026-13", "/work-logs/stats?month=2026", "/attendance/export.xlsx?month=x"])
def test_invalid_month_returns_400(client, path):
    r = client.get(API + path, headers=login(client, "COMPANY_MANAGER"))
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_MONTH"


def test_report_rejects_invalid_month_instead_of_looping(client):
    cm = login(client, "COMPANY_MANAGER")
    for query in ("from=2025-13&to=2026-11", "from=2025-01&to=2025-00", "from=abc&to=2026-11"):
        assert client.get(f"{API}/reports/employment?{query}", headers=cm).status_code == 400
    assert client.get(f"{API}/reports/employment?from=2020-01&to=2026-01", headers=cm).json()["error"]["code"] == "PERIOD_TOO_LONG"


def test_reply_cannot_quote_message_of_others(client):
    vm, wk = login(client, "VDREAM_MANAGER"), login(client, "WORKER")
    admin_id = client.get(f"{API}/messages/recipients?q=demo.admin", headers=vm).json()["data"]["groups"][0]["people"][0]["id"]
    secret = client.post(f"{API}/messages", headers=vm, json={"recipientIds": [admin_id], "title": "비공개 제목", "body": "비공개 본문"}).json()["data"]["id"]
    cm_id = next(p["id"] for g in client.get(f"{API}/messages/recipients", headers=wk).json()["data"]["groups"] for p in g["people"] if p["name"] == "이수진")
    r = client.post(f"{API}/messages", headers=wk, json={"recipientIds": [cm_id], "title": "t", "body": "b", "parentMessageId": secret})
    assert r.status_code == 404


def test_message_to_missing_user_is_rejected(client):
    r = client.post(f"{API}/messages", headers=login(client, "VDREAM_MANAGER"), json={"recipientIds": [999_999], "title": "t", "body": "b"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_RECIPIENT"


def test_attendance_export_uses_kst_and_korean_labels(client):
    r = client.get(f"{API}/attendance/export.xlsx?month={prev_month()}", headers=login(client, "COMPANY_MANAGER"))
    assert r.status_code == 200 and "%ED%95%98%EB%8A%98" in r.headers["content-disposition"]  # 파일명에 기업명(하늘)
    rows = [row for row in load_workbook(io.BytesIO(r.content))["일별"].iter_rows(min_row=2, values_only=True) if row[0] == "김민지" and row[5]]
    assert rows
    assert all(row[5][:2] in ("08", "09") for row in rows)  # 09:00 출근 계약. UTC로 찍히면 23시·00시가 된다
    assert {row[4] for row in rows} <= {"정상", "지각", "조퇴", "지각·조퇴"}


def test_correction_keeps_existing_times(client):
    cm = login(client, "COMPANY_MANAGER")
    emp = demo_worker_employment(client, cm)["employmentId"]
    days = client.get(f"{API}/attendance?month={prev_month()}&employment_id={emp}", headers=cm).json()["data"][0]["days"]
    day = next(d for d in days if d["record"] and d["record"]["checkInAt"] and d["record"]["checkOutAt"])
    r = client.put(f"{API}/attendance/correct", headers=cm, json={"employmentId": emp, "workDate": day["date"], "status": "NORMAL", "note": "상태만 정정"})
    assert r.status_code == 200, r.text
    assert r.json()["data"]["checkInAt"] == day["record"]["checkInAt"] and r.json()["data"]["checkOutAt"] == day["record"]["checkOutAt"]
    blank = client.put(f"{API}/attendance/correct", headers=cm, json={"employmentId": emp, "workDate": day["date"], "status": "NORMAL", "note": " "})
    assert blank.status_code == 400


def test_leave_cannot_exceed_balance_or_overlap(client):
    wk, cm = login(client, "WORKER"), login(client, "COMPANY_MANAGER")
    emp = demo_worker_employment(client, cm)["employmentId"]
    monday = date(today_kst().year + 1, 3, 1)
    monday += timedelta(days=(7 - monday.weekday()) % 7)
    assert client.put(f"{API}/leave-grants", headers=cm, json={"employmentId": emp, "year": monday.year, "grantedDays": 1}).status_code == 200

    def ask(d: date):
        return client.post(f"{API}/leaves", headers=wk, json={"leaveType": "ANNUAL", "startDate": d.isoformat(), "endDate": d.isoformat(), "reason": "테스트"})

    first = ask(monday)
    assert first.status_code == 200, first.text
    assert ask(monday).json()["error"]["code"] == "LEAVE_OVERLAP"
    assert ask(monday + timedelta(days=1)).json()["error"]["code"] == "INSUFFICIENT_LEAVE"  # 대기 중인 1일이 잔여를 이미 차지
    assert client.put(f"{API}/leave-grants", headers=cm, json={"employmentId": emp, "year": monday.year, "grantedDays": 0}).status_code == 200
    assert client.post(f"{API}/leaves/{first.json()['data']['id']}/approve", headers=cm).json()["error"]["code"] == "INSUFFICIENT_LEAVE"


def test_counseling_update_validates_score(client):
    vm = login(client, "VDREAM_MANAGER")
    row = client.get(f"{API}/counseling", headers=vm).json()["data"][0]
    body = {"workerId": row["workerId"], "method": row["method"], "counseledAt": row["counseledAt"], "topic": row["topic"], "content": row["content"], "conditionScore": 99}
    assert client.put(f"{API}/counseling/{row['id']}", headers=vm, json=body).status_code == 400


@pytest.mark.parametrize("path", ["/tasks", "/job-postings", "/employments/1", "/work-logs/1", "/files/1/url"])
def test_system_admin_cannot_read_work_data(client, path):
    assert client.get(API + path, headers=login(client, "SYSTEM_ADMIN")).status_code == 403


def test_resignation_date_must_not_be_past(client):
    r = client.post(f"{API}/resignations", headers=login(client, "WORKER"), json={"plannedDate": "2020-01-01", "reason": "테스트"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_DATE"


def test_account_password_rules(client):
    sa = login(client, "SYSTEM_ADMIN")
    base = {"loginId": "new.user", "name": "새 계정", "role": "VDREAM_MANAGER"}
    assert client.post(f"{API}/users", headers=sa, json=base).json()["error"]["code"] == "WEAK_PASSWORD"  # 기본 비밀번호 없음
    assert client.post(f"{API}/users", headers=sa, json=base | {"password": "short"}).status_code == 400
    assert client.post(f"{API}/users", headers=sa, json=base | {"role": "COMPANY_MANAGER", "companyId": 999_999, "password": "longenough1"}).status_code == 400
    assert client.post(f"{API}/users", headers=sa, json=base | {"password": "longenough1"}).status_code == 200


def test_upload_checks_extension(client):
    wk = login(client, "WORKER")
    me = client.get(f"{API}/auth/me", headers=wk).json()["data"]
    r = client.post(f"{API}/resumes/{me['id']}/photo", headers=wk, files={"file": ("photo.exe", io.BytesIO(b"\x89PNG"), "image/png")})
    assert r.status_code == 400 and r.json()["error"]["code"] == "FILE_TYPE_NOT_ALLOWED"


def test_seed_has_pending_employment_and_sample_files(client):
    cm = login(client, "COMPANY_MANAGER")
    assert any(e["status"] == "PENDING" for e in client.get(f"{API}/employments", headers=cm).json()["data"])
    logs = client.get(f"{API}/work-logs", headers=cm).json()["data"]
    assert any(client.get(f"{API}/work-logs/{w['id']}", headers=cm).json()["data"]["files"] for w in logs[:40] if w["workerName"] == "김민지")


def test_production_requires_real_jwt_secret():
    with pytest.raises(ValueError):
        Settings(app_env="production", jwt_secret=DEV_JWT_SECRET)
    with pytest.raises(ValueError):
        Settings(app_env="production", jwt_secret="short")
    assert Settings(app_env="production", jwt_secret="x" * 32).jwt_secret
