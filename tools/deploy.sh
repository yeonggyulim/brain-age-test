#!/usr/bin/env bash
# brain-age-test 배포 (GitHub Pages)
#   main     : 소스 (여기서 작업)
#   gh-pages : 배포 브랜치 — GitHub Pages 가 이 브랜치 루트를 서빙
#
# Pickle 의 GitHub 연결에는 Pages 설정 API 권한이 없어, gh-pages 브랜치를 푸시하면
# GitHub 이 자동으로 Pages 를 켜 준다(최초 1회). 이미 켜져 있으면 푸시만으로 재배포된다.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="yeonggyulim/brain-age-test"
URL="https://yeonggyulim.github.io/brain-age-test/"

git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$REPO.git"
git remote set-url origin "https://github.com/$REPO.git"

echo "→ main 푸시"
git push -u origin HEAD:main
echo "→ gh-pages 푸시 (배포)"
git push -f origin HEAD:gh-pages

echo "→ 빌드 대기"
for i in $(seq 1 40); do
  status=$(gh api "repos/$REPO/pages/builds/latest" --jq '.status' 2>/dev/null || echo unknown)
  printf '  [%s] %s\n' "$i" "$status"
  [ "$status" = "built" ] && break
  [ "$status" = "errored" ] && { echo "✗ 빌드 실패"; exit 1; }
  sleep 6
done

code=$(curl -s -o /dev/null -w '%{http_code}' "$URL")
echo "HTTP $code  $URL"
[ "$code" = "200" ] || exit 1
