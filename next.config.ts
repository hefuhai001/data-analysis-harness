/**
 * 作用：Next.js 配置，将 dockerode、mysql2 标记为服务端外部依赖避免打包报错。
 * 位置：Next 构建与运行时自动读取。
 * 输入：无。
 * 输出：NextConfig 配置对象。
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["dockerode", "mysql2", "minio"],
};

export default nextConfig;
