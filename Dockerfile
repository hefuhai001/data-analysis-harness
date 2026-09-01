# 应用主镜像构建文件：多阶段构建 Next.js 应用（构建阶段 + 运行阶段）。
FROM node:20-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=build DB_PASSWORD=build DB_NAME=build AUTH_SECRET=build-only-placeholder ADMIN_EMAIL=build@example.com ADMIN_PASSWORD=build-only-placeholder
RUN pnpm build

FROM node:20-alpine AS runner
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app /app
EXPOSE 3000
CMD ["pnpm", "start"]
