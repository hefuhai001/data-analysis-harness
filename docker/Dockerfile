# Agent 沙箱镜像构建文件：基于 Alpine 安装 Python 及数据分析依赖（pandas、numpy、sklearn、matplotlib 等）。
FROM alpine:3.20
RUN sed -i 's/dl-cdn.alpinelinux.org/mirrors.aliyun.com/g' /etc/apk/repositories \
  && apk add --no-cache python3 py3-pip bash curl coreutils \
  && pip3 install --break-system-packages -i https://pypi.tuna.tsinghua.edu.cn/simple \
     pandas~=2.3 numpy~=2.3 pyarrow~=21.0 openpyxl~=3.1 xlsxwriter~=3.2 \
     scipy~=1.16 scikit-learn~=1.7 statsmodels~=0.14 sympy~=1.14 \
     matplotlib~=3.10 seaborn~=0.13 \
     polars~=1.32 duckdb~=1.4 \
     sqlalchemy~=2.0 pymysql~=1.1 requests~=2.32 beautifulsoup4~=4.13 lxml~=6.0
WORKDIR /data
CMD ["sh"]
