#!/usr/bin/env bash
# Ubuntu 24.04 EC2 최초 1회. 사용법: bash ec2-bootstrap.sh <github-repo-url>
set -euo pipefail
sudo apt-get update && sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
git clone "$1" ~/my-vdream
cp ~/my-vdream/.env.example ~/my-vdream/.env
echo "~/my-vdream/.env 를 채운 뒤 다시 로그인하세요. 첫 배포는 GitHub Actions deploy 워크플로가 합니다"
echo "(수동: IMAGE_TAG=sha-<CI를 통과한 커밋> bash ~/my-vdream/deploy/deploy.sh)."
echo "GitHub 시크릿 EC2_HOST_FINGERPRINT 에는 다음 값을 넣으세요:"
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub | awk '{print $2}'
