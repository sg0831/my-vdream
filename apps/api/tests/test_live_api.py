"""실행 중인 API 서버를 HTTP로 확인하는 통합 테스트. LIVE_API_URL이 있을 때만 실행한다.
루트 compose.yaml의 integration-test가 운영 이미지로 띄운 API(test-api)를 가리키도록 설정한다.
"""
import os

import httpx
import pytest

BASE_URL = os.environ.get("LIVE_API_URL")
pytestmark = pytest.mark.skipif(not BASE_URL, reason="LIVE_API_URL 미설정")


def test_health_reaches_database():
    r = httpx.get(f"{BASE_URL}/api/health")

    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_demo_login_and_me_over_http(client):  # client 픽스처가 같은 DB에 시드를 넣는다
    r = httpx.post(f"{BASE_URL}/api/v1/auth/demo-login", json={"role": "WORKER"})
    assert r.status_code == 200, r.text
    headers = {"Authorization": f"Bearer {r.json()['data']['token']}"}

    me = httpx.get(f"{BASE_URL}/api/v1/auth/me", headers=headers)

    assert me.status_code == 200, me.text
    assert me.json()["data"]["loginId"] == "demo.worker"
