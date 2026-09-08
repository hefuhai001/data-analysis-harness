# 应用主镜像构建文件：多阶段构建 Next.js 应用（构建阶段 + 运行阶段）。
# 全程使用国内镜像加速：npmmirror（npm/pnpm 包）+ corepack 镜像源。
FROM node:22-alpine AS build
WORKDIR /app
# corepack 从 npmmirror 下载 pnpm，避免默认 npm 源慢
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
# pnpm 走 npmmirror，装依赖提速
RUN pnpm config set registry https://registry.npmmirror.com
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=build DB_PASSWORD=build DB_NAME=build AUTH_SECRET=build-only-placeholder ADMIN_EMAIL=build@example.com ADMIN_PASSWORD=build-only-placeholder
RUN pnpm build

FROM node:22-alpine AS runner
WORKDIR /app
ENV COREPACK_NPM_REGISTRY=https://registry.npmmirror.com
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app /app
EXPOSE 3000
CMD ["pnpm", "start"]
