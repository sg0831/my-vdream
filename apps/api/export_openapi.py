"""서버를 띄우지 않고 OpenAPI JSON을 표준 출력으로 내보낸다. scripts/generate-types.sh가 api 컨테이너에서 실행한다."""
import json
import os

os.environ.setdefault("SEED_ON_EMPTY", "false")

from app.main import app  # noqa: E402

print(json.dumps(app.openapi(), ensure_ascii=False, indent=1, sort_keys=True))
