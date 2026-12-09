#!/usr/bin/env bash
# Ubuntu 24.04 EC2 최초 1회. 사용법: bash ec2-bootstrap.sh <github-repo-url>
set -euo pipefail
sudo apt-get update && sudo apt-get install -y ca-certificates curl git

# 2GB 스왑 (t3.micro는 RAM 1GB). 평소에는 거의 쓰지 않고, 배포 순간(이미지 받기·DB 백업·새 컨테이너 시작)의
# 메모리 급증만 받아내 OOM 종료를 막는다. swappiness 10: RAM이 정말 모자랄 때만 스왑으로 내린다
if ! sudo swapon --show | grep -q '^/swapfile'; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swappiness.conf
sudo sysctl --system >/dev/null

# sshd가 ED25519 호스트 키만 제시하게 한다. deploy 워크플로(appleboy/ssh-action)는 서버가 제시한 호스트 키 하나를
# EC2_HOST_FINGERPRINT와 비교하는데, 기본 설정에서는 ED25519가 아닌 키로 협상돼 "host key fingerprint mismatch"로 실패한다
SSHD_HOSTKEY_CONF=/etc/ssh/sshd_config.d/50-my-vdream-hostkey.conf
echo 'HostKeyAlgorithms ssh-ed25519' | sudo tee "$SSHD_HOSTKEY_CONF" >/dev/null
if sudo sshd -t; then
  sudo systemctl reload ssh
else
  sudo rm -f "$SSHD_HOSTKEY_CONF"
  echo "sshd 설정 검사에 실패해 $SSHD_HOSTKEY_CONF 를 되돌렸습니다" >&2
  exit 1
fi

curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
git clone "$1" ~/my-vdream
cp ~/my-vdream/.env.example ~/my-vdream/.env
echo "~/my-vdream/.env 를 채운 뒤 다시 로그인하세요. 첫 배포는 GitHub Actions deploy 워크플로가 합니다"
echo "(수동: IMAGE_TAG=sha-<CI를 통과한 커밋> bash ~/my-vdream/deploy/deploy.sh)."
echo "GitHub 시크릿 EC2_HOST_FINGERPRINT 에는 다음 값(ED25519 호스트 키 지문)을 넣으세요:"
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub | awk '{print $2}'
