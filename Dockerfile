# 1단계: 의존성 설치 및 Next.js standalone 빌드
FROM node:24-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG APP_VERSION=v1.0.0-dev
ARG APP_BUILD_SHA=dev
ARG APP_BUILD_TIME=local
ENV NEXT_PUBLIC_APP_VERSION=$APP_VERSION
ENV NEXT_PUBLIC_BUILD_SHA=$APP_BUILD_SHA
ENV NEXT_PUBLIC_BUILD_TIME=$APP_BUILD_TIME
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# 2단계: 경량 프로덕션 런타임 (한글 PDF용 나눔고딕 폰트 포함)
FROM node:24-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV TZ=Asia/Seoul
ENV DATA_DIR=/app/data
ENV PDF_DIR=/app/data/pdfs

RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-nanum tzdata \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

RUN mkdir -p /app/data/pdfs

EXPOSE 3000
CMD ["node", "server.js"]
