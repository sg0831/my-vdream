"""S3 저장 경로 통합 테스트. 아래 둘 중 하나가 있을 때만 실행한다.

- S3_TEST_ENDPOINT: S3 호환 서버(moto). 루트 compose.yaml의 integration-test가 test-s3를 가리키게 한다 (CI).
- S3_TEST_BUCKET: 실제 AWS S3 버킷. 루트 compose.s3.yaml의 s3-check가 s3.local.env의 키로 실행한다 (수동).
  버킷을 만들지 않고 이미 있는 버킷을 쓰며, 테스트가 올린 객체는 끝날 때 모두 지운다.

올리기 → 임시 링크로 내려받기 → 교체·삭제 시 이전 객체가 실제로 지워지는지까지 확인한다
(IAM 정책에 PutObject · GetObject · DeleteObject가 모두 있어야 통과한다).
"""
import io
import os

import httpx
import pytest

ENDPOINT = os.environ.get("S3_TEST_ENDPOINT")
REAL_BUCKET = os.environ.get("S3_TEST_BUCKET")
pytestmark = pytest.mark.skipif(not (ENDPOINT or REAL_BUCKET), reason="S3_TEST_ENDPOINT · S3_TEST_BUCKET 미설정")

PDF = b"%PDF-1.4 demo"
PNG = b"\x89PNG\r\n\x1a\n0000"


@pytest.fixture
def s3_settings(monkeypatch):
    """앱 설정을 S3 저장소로 바꾸고, 같은 설정의 boto3 클라이언트를 돌려준다."""
    from app import storage
    from app.config import settings

    if ENDPOINT:  # moto는 아무 키나 받는다. 버킷도 직접 만든다
        monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
        monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
        conf = {"s3_bucket": "mv-test", "s3_region": "us-east-1", "s3_endpoint": ENDPOINT}
    else:  # 실제 AWS: 키는 환경 변수(AWS_ACCESS_KEY_ID 등)에서 boto3가 읽는다
        conf = {"s3_bucket": REAL_BUCKET, "s3_region": os.environ.get("S3_REGION", settings.s3_region), "s3_endpoint": ""}
    for k, v in {"storage_backend": "s3", **conf}.items():
        monkeypatch.setattr(settings, k, v)
    client = storage.s3()
    if ENDPOINT:
        client.create_bucket(Bucket=conf["s3_bucket"])
    return client, conf["s3_bucket"]


def _key(fid: int) -> str:
    from app import models as M
    from app.db import SessionLocal

    with SessionLocal() as db:
        return db.get(M.File, fid).storage_key


def _exists(s3, bucket: str, key: str) -> bool:
    from botocore.exceptions import ClientError

    try:
        s3.head_object(Bucket=bucket, Key=key)
        return True
    except ClientError as e:
        code = e.response["Error"]["Code"]
        if code in ("404", "NoSuchKey"):
            return False
        # 실제 AWS의 확인용 키에는 s3:ListBucket이 없어서, 없는 객체도 404 대신 403으로 온다.
        # 같은 키로 이 버킷/*의 객체를 이미 읽었으므로(위 HeadObject·내려받기) 403은 '없음'으로 본다.
        if not ENDPOINT and code in ("403", "AccessDenied"):
            return False
        raise


def test_upload_download_and_delete(client, s3_settings):
    from conftest import login

    from app.domain import today_kst

    s3, bucket = s3_settings
    h = login(client, "WORKER")
    me = client.get("/api/v1/auth/me", headers=h).json()["data"]
    left: list[str] = []  # 테스트가 끝날 때 버킷에 남아 있으면 지울 키
    try:
        # 업무일지 첨부: 올리기 → 버킷에 객체 생성 → 임시 링크로 같은 내용 내려받기
        d = today_kst().isoformat()  # 서버와 같은 KST 기준 (UTC 날짜를 쓰면 KST 0~9시에 다른 날이 된다)
        r = client.post(f"/api/v1/work-logs/me/{d}/files", headers=h, files={"file": ("결과물.pdf", io.BytesIO(PDF), "application/pdf")})
        assert r.status_code == 200, r.text
        fid = r.json()["data"]["files"][-1]["id"]
        key = _key(fid)
        left.append(key)
        assert _exists(s3, bucket, key), "PutObject 후 객체가 버킷에 없다"
        url = client.get(f"/api/v1/files/{fid}/url", headers=h).json()["data"]["url"]
        assert url.startswith(ENDPOINT or "https://"), url
        got = httpx.get(url)
        assert got.status_code == 200, got.text
        assert got.content == PDF

        # 첨부 삭제 → 버킷에서도 사라진다 (DeleteObject)
        r = client.delete(f"/api/v1/work-logs/me/{d}/files/{fid}", headers=h)
        assert r.status_code == 200, r.text
        assert not _exists(s3, bucket, key), "첨부를 지웠는데 객체가 버킷에 남아 있다 (DeleteObject 권한 확인)"

        # 증명사진: 올리기 → 내려받기 → 교체하면 이전 사진 객체가 지워진다
        for i in range(2):
            p = client.post(f"/api/v1/resumes/{me['id']}/photo", headers=h, files={"file": ("me.png", io.BytesIO(PNG), "image/png")})
            assert p.status_code == 200, p.text
            pid = p.json()["data"]["photoFileId"]
            left.append(_key(pid))
            if i == 0:
                purl = client.get(f"/api/v1/files/{pid}/url", headers=h).json()["data"]["url"]
                assert httpx.get(purl).status_code == 200
        first, second = left[-2], left[-1]
        assert not _exists(s3, bucket, first), "사진을 바꿨는데 이전 객체가 버킷에 남아 있다"
        assert _exists(s3, bucket, second)
    finally:
        for k in left:
            s3.delete_object(Bucket=bucket, Key=k)
