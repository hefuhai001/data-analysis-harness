// Next.js 配置文件：定义构建与运行时行为，这里将 dockerode、mysql2 标记为服务端外部依赖。
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["dockerode", "mysql2"],
};

export default nextConfig;
