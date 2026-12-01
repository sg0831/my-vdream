from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "dev-secret-change-me-dev-secret-change-me"
MIN_JWT_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    database_url: str = "sqlite:///./dev.db"
    jwt_secret: str = DEV_JWT_SECRET
    jwt_ttl_hours: int = 24
    demo_password: str = "demo1234!"
    storage_backend: str = "local"  # local | s3
    upload_dir: str = "./uploads"
    s3_bucket: str = ""
    s3_region: str = "ap-northeast-2"
    s3_endpoint: str = ""  # MinIO 등 S3 호환 저장소. 비우면 AWS
    rate_limit_login: str = "20/minute"
    rate_limit_upload: str = "10/minute"
    cors_origins: str = "http://localhost:5173"
    minimum_wage_hourly: int = 10320
    seed_on_empty: bool = True
    seed_admin_login_id: str = ""  # 비데모 시스템관리자 (둘 다 있을 때만 생성)
    seed_admin_password: str = ""

    @model_validator(mode="after")
    def _require_real_secret_in_production(self) -> "Settings":
        if self.app_env == "production" and (self.jwt_secret == DEV_JWT_SECRET or len(self.jwt_secret) < MIN_JWT_SECRET_LENGTH):
            raise ValueError(f"운영 환경에서는 JWT_SECRET을 {MIN_JWT_SECRET_LENGTH}자 이상의 고유한 값으로 설정해야 합니다.")
        return self


settings = Settings()
