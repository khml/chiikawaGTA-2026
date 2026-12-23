FROM nginx:1.27-alpine
# 鍵はイメージの中で作り、リポジトリには置かない
RUN apk add --no-cache openssl && openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
  -days 90 -subj "/CN=chiikawa-town" -addext "subjectAltName=IP:10.46.162.1,DNS:localhost" \
  -keyout /etc/nginx/town.key -out /etc/nginx/town.crt
COPY nginx.conf /etc/nginx/nginx.conf
COPY site /usr/share/nginx/html
EXPOSE 80
