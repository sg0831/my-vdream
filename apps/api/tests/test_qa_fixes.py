"""최종 QA에서 나온 문제의 회귀 테스트: 날짜 형식 오류 문구, 퇴사 예정일 범위, 오늘 할 일 기한 초과, 완료 메모·재오픈 사유."""
import importlib.util
from datetime import timedelta
from pathlib import Path

from conftest import login

from app import models as M
from app.db import SessionLocal
from app.domain import today_kst
from app.labels import duration_ko

API = "/api/v1"


def test_date_format_error_names_the_field_in_korean(client):
    """연도를 6자리로 넣으면 내부 항목 이름(plannedDate) 대신 화면의 항목 이름과 고칠 방법을 알려 준다."""
    r = client.post(f"{API}/resignations", headers=login(client, "WORKER"), json={"plannedDate": "202612-12-09", "reason": "테스트"})
    assert r.status_code == 422
    err = r.json()["error"]
    assert err["code"] == "VALIDATION_ERROR"
    assert "퇴사 예정일" in err["message"] and "연도는 4자리" in err["message"]
    assert "plannedDate" not in err["message"] and "planned_date" not in err["message"]


def test_validation_error_never_shows_internal_field_name(client):
    """사전에 없는 항목이어도 내부 이름을 드러내지 않는다."""
    body = {"employmentId": 1, "year": "올해", "grantedDays": 15, "internalFlag": True}
    r = client.put(f"{API}/leave-grants", headers=login(client, "COMPANY_MANAGER"), json=body)
    assert r.status_code == 422
    msg = r.json()["error"]["message"]
    assert "연도: 숫자로 입력" in msg and "internalFlag" not in msg


def test_resignation_date_within_one_year(client):
    far = (today_kst() + timedelta(days=366)).isoformat()
    r = client.post(f"{API}/resignations", headers=login(client, "WORKER"), json={"plannedDate": far, "reason": "테스트"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_DATE"
    assert "1년 이내" in r.json()["error"]["message"]


def test_duration_ko():
    assert duration_ko(571) == "9시간 31분"
    assert duration_ko(120) == "2시간"
    assert duration_ko(25) == "25분"


def test_old_attendance_notification_wording_migration():
    """분 단위로 저장된 옛 지각·조퇴 알림 문구를 지금 형식으로 고친다. 60분 미만과 이미 고친 문구는 그대로 둔다."""
    path = Path(__file__).parents[1] / "alembic" / "versions" / "b4d81f6a2c3e_attendance_notification_wording.py"
    spec = importlib.util.spec_from_file_location("attendance_notification_wording", path)
    mig = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mig)
    assert mig.readable_body("김민지 571분 지각") == "김민지 9시간 31분 지각"
    assert mig.readable_body("김민지 120분 조퇴") == "김민지 2시간 조퇴"
    assert mig.readable_body("남궁 민수 75분 지각") == "남궁 민수 1시간 15분 지각"
    assert mig.readable_body("김민지 25분 지각") is None
    assert mig.readable_body("김민지 9시간 31분 지각") is None
    assert mig.readable_body("김민지 휴가 신청") is None


def test_task_overdue_note_and_reopen_reason(client):
    cm, wk = login(client, "COMPANY_MANAGER"), login(client, "WORKER")
    emp = next(b for b in client.get(f"{API}/leaves", headers=cm).json()["data"]["balances"] if b["workerName"] == "김민지")
    tid = client.post(f"{API}/tasks", headers=cm, json={"employmentId": emp["employmentId"], "title": "QA 회귀 업무"}).json()["data"]["id"]

    # 홈의 '오늘 할 일'에도 기한 초과가 내려온다
    with SessionLocal() as db:
        db.get(M.Task, tid).due_date = today_kst() - timedelta(days=1)
        db.commit()
    todo = client.get(f"{API}/attendance/today", headers=wk).json()["data"]["todoTasks"]
    assert next(t for t in todo if t["id"] == tid)["overdue"] is True

    # 완료 메모는 근로자와 담당자 업무 상세에 모두 내려온다
    assert client.post(f"{API}/tasks/{tid}/complete", headers=wk, json={"note": "  검수까지 마쳤습니다  "}).status_code == 200
    for h in (wk, cm):
        assert client.get(f"{API}/tasks/{tid}", headers=h).json()["data"]["completionNote"] == "검수까지 마쳤습니다"

    # 재오픈 사유도 업무 상세에 내려온다
    assert client.post(f"{API}/tasks/{tid}/reopen", headers=cm, json={"note": "오타를 고쳐 주세요"}).status_code == 200
    for h in (wk, cm):
        t = client.get(f"{API}/tasks/{tid}", headers=h).json()["data"]
        assert t["status"] == "IN_PROGRESS" and t["reopenReason"] == "오타를 고쳐 주세요"

    # 다시 완료하면 지난 재오픈 사유는 지운다
    assert client.post(f"{API}/tasks/{tid}/complete", headers=wk, json={"note": None}).status_code == 200
    t = client.get(f"{API}/tasks/{tid}", headers=cm).json()["data"]
    assert t["status"] == "COMPLETED" and t["reopenReason"] is None and t["completionNote"] is None
