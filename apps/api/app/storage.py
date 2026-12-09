import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import jwt
from fastapi import UploadFile
from sqlalchemy.orm import Session

from . import models as M
from .config import settings
from .core import AppError
from .enums import FilePurpose


def s3():
    import boto3
    from botocore.config import Config
    if settings.s3_endpoint:  # S3 호환 서버(moto 등)
        endpoint, style = settings.s3_endpoint, "path"
    else:  # 실제 AWS: 리전 주소를 써야 사전 서명 URL이 전역 주소(us-east-1)로 가지 않는다
        endpoint, style = f"https://s3.{settings.s3_region}.amazonaws.com", "virtual"
    return boto3.client("s3", region_name=settings.s3_region, endpoint_url=endpoint,
                        config=Config(signature_version="s3v4", s3={"addressing_style": style}))

# 확장자 → 허용 MIME (기술스펙 4.8: MIME·확장자·크기 검사)
IMAGE_TYPES = {"jpg": {"image/jpeg"}, "jpeg": {"image/jpeg"}, "png": {"image/png"}}
DOCUMENT_TYPES = {
    "pdf": {"application/pdf"},
    "docx": {"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
    "xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
    "zip": {"application/zip", "application/x-zip-compressed"},
}
# 확장자 → 파일 앞부분 시그니처. 선언된 MIME만 믿지 않고 실제 내용도 확인한다
MAGIC: dict[str, tuple[bytes, ...]] = {
    "jpg": (b"\xff\xd8\xff",), "jpeg": (b"\xff\xd8\xff",), "png": (b"\x89PNG\r\n\x1a\n",), "pdf": (b"%PDF-",),
    "docx": (b"PK\x03\x04",), "xlsx": (b"PK\x03\x04",), "zip": (b"PK\x03\x04", b"PK\x05\x06"),
}
ALLOWED: dict[FilePurpose, tuple[dict[str, set[str]], int]] = {
    FilePurpose.PROFILE_PHOTO: (IMAGE_TYPES, 5),
    FilePurpose.WORK_LOG_ATTACHMENT: (IMAGE_TYPES | DOCUMENT_TYPES, 10),
}


async def save_upload(db: Session, f: UploadFile, purpose: FilePurpose, user_id: int) -> M.File:
    types, mb = ALLOWED[purpose]
    name = f.filename or ""
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if (f.content_type or "") not in types.get(ext, set()):
        raise AppError("FILE_TYPE_NOT_ALLOWED", "허용되지 않는 파일 형식입니다.")
    limit = mb * 1024 * 1024
    data = await f.read(limit + 1)  # 제한보다 큰 파일을 통째로 메모리에 올리지 않는다
    if len(data) > limit:
        raise AppError("FILE_TOO_LARGE", f"{mb}MB 이하 파일만 올릴 수 있습니다.")
    if not data:
        raise AppError("FILE_EMPTY", "빈 파일은 올릴 수 없습니다.")
    if not data.startswith(MAGIC[ext]):
        raise AppError("FILE_TYPE_NOT_ALLOWED", "파일 내용이 확장자와 맞지 않습니다.")
    return store_file(db, data, name, ext, f.content_type or "", purpose, user_id)


def store_file(db: Session, data: bytes, name: str, ext: str, mime_type: str, purpose: FilePurpose, user_id: int) -> M.File:
    """검사를 마친 바이트를 저장소에 쓰고 files 행을 만든다. 업로드와 시드가 함께 쓴다."""
    now = datetime.now(UTC)
    key = f"{purpose.value.lower()}/{now:%Y/%m}/{uuid.uuid4().hex}.{ext}"
    if settings.storage_backend == "s3":
        s3().put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=mime_type)
    else:
        path = Path(settings.upload_dir) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    row = M.File(storage_key=key, original_name=name, mime_type=mime_type, size_bytes=len(data), purpose=purpose, uploaded_by=user_id)
    db.add(row)
    db.flush()
    return row


def delete_file(db: Session, f: M.File) -> None:
    """files 행과 저장소의 실제 파일을 함께 지운다 (교체·삭제로 더는 참조되지 않는 파일)."""
    if settings.storage_backend == "s3":
        s3().delete_object(Bucket=settings.s3_bucket, Key=f.storage_key)
    else:
        (Path(settings.upload_dir) / f.storage_key).unlink(missing_ok=True)
    db.delete(f)


def download_url(f: M.File) -> str:
    if settings.storage_backend == "s3":
        return s3().generate_presigned_url(
            "get_object", Params={"Bucket": settings.s3_bucket, "Key": f.storage_key,
                                  "ResponseContentDisposition": f"attachment; filename*=UTF-8''{__import__('urllib.parse').parse.quote(f.original_name)}"}, ExpiresIn=600)
    sig = jwt.encode({"fid": f.id, "exp": datetime.now(UTC) + timedelta(minutes=10)}, settings.jwt_secret, algorithm="HS256")
    return f"/api/v1/files/{f.id}/content?sig={sig}"


def verify_sig(fid: int, sig: str) -> bool:
    try:
        return jwt.decode(sig, settings.jwt_secret, algorithms=["HS256"]).get("fid") == fid
    except jwt.PyJWTError:
        return False
