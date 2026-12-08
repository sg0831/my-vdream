#!/usr/bin/env bash
# EC2에서 실행. CD 워크플로가 SSH로 `IMAGE_TAG=sha-<커밋> bash deploy/deploy.sh` 로 호출한다.
# 수동 롤백: IMAGE_TAG=sha-<커밋> bash deploy/deploy.sh   (IMAGE_TAG가 없으면 실패한다. latest는 쓰지 않는다)
#
# 순서: DB 백업 → 새 이미지 받기 → 기동 → 서버 안에서 헬스 체크 → 실패하면 직전 정상 태그로 자동 롤백
set -euo pipefail
cd "$(dirname "$0")"
set -a; source ../.env; set +a

: "${IMAGE_TAG:?IMAGE_TAG=sha-<커밋> 을 지정하세요 (latest로는 배포하지 않습니다)}"
export IMAGE_TAG
LAST_GOOD_FILE=.last-good-tag          # 마지막으로 헬스 체크를 통과한 태그 (git에 올리지 않는다)
BACKUP_DIR=../backups
compose() { docker compose -f docker-compose.yml "$@"; }

healthy() {
  # Caddy를 거치지 않고 API 컨테이너 안에서 직접 확인한다. 마이그레이션·첫 시드까지 최대 3분 기다린다
  for _ in $(seq 1 36); do
    if compose exec -T api python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health', timeout=3)" >/dev/null 2>&1; then
      return 0
    fi
    sleep 5
  done
  return 1
}

# 1) 배포 전 DB 백업 (마이그레이션은 되돌리기 어렵다). 최근 10개만 남긴다
if compose ps --status running --services 2>/dev/null | grep -qx mysql; then
  mkdir -p "$BACKUP_DIR"
  out="$BACKUP_DIR/predeploy-$(date -u +%Y%m%dT%H%M%SZ)-${IMAGE_TAG}.sql.gz"
  compose exec -T -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql \
    mysqldump -uroot --single-transaction --routines --no-tablespaces "$MYSQL_DATABASE" | gzip > "$out"
  ls -1t "$BACKUP_DIR"/predeploy-*.sql.gz | tail -n +11 | xargs -r rm -f
  echo "DB 백업: $out"
fi

# 2) 새 이미지로 기동
compose pull
compose up -d --remove-orphans

# 3) 확인. 실패하면 직전 정상 태그로 되돌린다
if healthy; then
  echo "$IMAGE_TAG" > "$LAST_GOOD_FILE"
  docker image prune -f
  echo "배포 완료: $IMAGE_TAG"
  exit 0
fi

echo "헬스 체크 실패: $IMAGE_TAG" >&2
compose logs --tail 100 api >&2 || true
prev=$(cat "$LAST_GOOD_FILE" 2>/dev/null || true)
if [ -n "$prev" ] && [ "$prev" != "$IMAGE_TAG" ]; then
  echo "직전 정상 태그 $prev 로 되돌립니다. 마이그레이션이 적용됐다면 $BACKUP_DIR 의 백업으로 DB를 확인하세요." >&2
  git -C .. -c advice.detachedHead=false checkout --quiet --force "${prev#sha-}" || true
  IMAGE_TAG="$prev" compose up -d --remove-orphans
  healthy && echo "롤백 완료: $prev" >&2 || echo "롤백 후에도 헬스 체크 실패. 수동 확인이 필요합니다." >&2
fi
exit 1
