FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

# 개발·테스트 단계. 루트 compose.yaml이 `target: test`로 쓴다 (개발 서버 web은 명령만 vite로 바꾼다)
FROM deps AS test
CMD ["sh", "-c", "npx tsc --noEmit && npx vitest run"]

FROM deps AS build
# 랜딩의 GitHub 링크. 비우면 링크를 숨긴다
ARG VITE_GITHUB_URL=""
ENV VITE_GITHUB_URL=$VITE_GITHUB_URL
RUN npm run build

# dist만 담은 이미지. 시작 시 공유 볼륨(/srv/web)으로 복사하고 종료한다 (Caddy가 서빙)
FROM alpine:3.20
COPY --from=build /app/dist /dist
CMD ["sh", "-c", "rm -rf /srv/web/* && cp -r /dist/. /srv/web/"]
