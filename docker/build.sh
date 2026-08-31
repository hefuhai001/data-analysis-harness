#!/usr/bin/env bash
# 构建脚本：构建 agent-sandbox:latest 沙箱镜像。
set -e
cd "$(dirname "$0")"
docker build -t agent-sandbox:latest .
