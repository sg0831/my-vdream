#!/usr/bin/env bash
# API의 OpenAPI 스키마로 프론트 TypeScript 타입을 다시 만든다. Docker만 있으면 된다.
# 결과는 apps/web/openapi.json, apps/web/src/api-schema.d.ts에 쓰인다. CI는 결과가 커밋된 파일과 같은지 검사한다.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose build --quiet api web
docker compose run --rm --no-deps -T api python export_openapi.py > apps/web/openapi.json
docker compose run --rm --no-deps -T web npx openapi-typescript openapi.json -o src/api-schema.d.ts
