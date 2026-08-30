FROM alpine:3.20
RUN sed -i 's/dl-cdn.alpinelinux.org/mirrors.aliyun.com/g' /etc/apk/repositories \
  && apk add --no-cache python3 py3-pip bash curl coreutils \
  && pip3 install --break-system-packages -i https://pypi.tuna.tsinghua.edu.cn/simple \
     pandas~=2.3 numpy~=2.3 pyarrow~=21.0 openpyxl~=3.1
WORKDIR /data
CMD ["sh"]
