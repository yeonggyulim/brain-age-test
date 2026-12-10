#!/usr/bin/env bash
# brain-age-test 배포 스크립트 (GitHub Pages · main 브랜치 루트)
#   tools/deploy.sh            # 저장소가 이미 있어야 함
# 사전 조건: gh 로그인(yeonggyulim), 원격 저장소 yeonggyulim/brain-age-test 가 존재
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="yeonggyulim/brain-age-test"
URL="https://yeonggyulim.github.io/brain-age-test/"

if ! gh repo view "$REPO" >/dev/null 2>&1; then
  echo "✗ 저장소 $REPO 가 없습니다. 먼저 만들어야 합니다."
  echo "  https://github.com/new  →  name: brain-age-test, Public, README/ignore/license 없이 생성"
  exit 2
fi

git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$REPO.git"
git remote set-url origin "https://github.com/$REPO.git"
git push -u origin HEAD:main

if ! gh api "repos/$REPO/pages" >/dev/null 2>&1; then
  echo "→ Pages 활성화 (main / 루트)"
  gh api -X POST "repos/$REPO/pages" \
    -H "Accept: application/vnd.github+json" \
    -f 'source[branch]=main' -f 'source[path]=/' >/dev/null
fi

echo "→ 빌드 대기"
for i in $(seq 1 40); do
  status=$(gh api "repos/$REPO/pages/builds/latest" --jq '.status' 2>/dev/null || echo unknown)
  echo "  [$i] $status"
  [ "$status" = "built" ] && break
  [ "$status" = "errored" ] && { echo "✗ 빌드 실패"; exit 1; }
  sleep 6
done

code=$(curl -s -o /dev/null -w '%{http_code}' "$URL")
echo "HTTP $code  $URL"
[ "$code" = "200" ] || exit 1
