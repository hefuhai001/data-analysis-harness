# Agent 沙箱镜像构建文件：基于 Debian 安装 Python 与 R 及数据分析依赖。
# 说明：选用 Debian 而非 Alpine，是因为 musl 无 CRAN 二进制源，R 包需源码编译耗时过长；
# Debian 提供官方 r-cran-* 二进制包（apt 直装），Python 栈各 wheel 也均支持 cp311。
# 额外预装 mc（MinIO 客户端）：多机部署时 runCommand 前后经它与 MinIO 同步项目文件。
#
# 分层原则（各层独立缓存，互不失效）：
#   L1 apt 系统栈（Debian 源 → 阿里云）  —— 极少变动
#   L2 mc 二进制下载                     —— 仅在更换 mc 版本/源时重跑
#   L3 R CRAN 镜像 + pip Python 栈（清华源）—— 仅在依赖清单变动时重跑
FROM debian:bookworm-slim

# L1：系统包（R 二进制 + 基础工具）
RUN sed -i 's|deb.debian.org|mirrors.aliyun.com|g' /etc/apt/sources.list.d/debian.sources \
  && apt-get update \
  && apt-get install -y --no-install-recommends \
     ca-certificates bash curl coreutils \
     python3 python3-pip \
     r-base r-cran-dplyr r-cran-ggplot2 r-cran-tidyr r-cran-readr r-cran-purrr \
     r-cran-tibble r-cran-stringr r-cran-forcats r-cran-lubridate r-cran-data.table \
     r-cran-jsonlite r-cran-dbi r-cran-rmysql r-cran-httr \
  && rm -rf /var/lib/apt/lists/*

# L2：mc（MinIO 客户端，静态二进制）
RUN curl -fsSL --retry 3 -o /usr/local/bin/mc \
      https://dl.min.io/client/mc/release/linux-amd64/mc \
  && chmod +x /usr/local/bin/mc

# L3：R 镜像源 + Python 数据分析栈
RUN echo 'options(repos = c(CRAN = "https://mirrors.tuna.tsinghua.edu.cn/CRAN/"))' >> /etc/R/Rprofile.site \
  && pip3 install --break-system-packages -i https://pypi.tuna.tsinghua.edu.cn/simple \
     pandas~=2.3 numpy~=2.3 pyarrow~=21.0 openpyxl~=3.1 xlsxwriter~=3.2 \
     scipy~=1.16 scikit-learn~=1.7 statsmodels~=0.14 sympy~=1.14 \
     matplotlib~=3.10 seaborn~=0.13 \
     polars~=1.32 duckdb~=1.4 \
     sqlalchemy~=2.0 pymysql~=1.1 requests~=2.32 beautifulsoup4~=4.13 lxml~=6.0

WORKDIR /data
CMD ["sh"]
