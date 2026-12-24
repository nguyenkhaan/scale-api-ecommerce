# Runbook triển khai cloud mục tiêu trên Azure Kubernetes Service (AKS — R22 / ADR-006)

Tài liệu này hướng dẫn người thực hiện đồ án ở Giai đoạn 2 dựng, kiểm tra và dọn dẹp môi trường cloud **SaleScale** trên AKS theo đúng kiến trúc đã chốt tại [ADR-006](../decisions/006-aks-cloud-target.md).

- **Phạm vi:** 2 API pod Go/Gin, 3 worker nền (`expiry-worker`, `outbox-publisher`, `notification-worker`), 2 frontend pod, Redis và RabbitMQ đơn node trong cluster, PostgreSQL trên **Azure Database for PostgreSQL Flexible Server**, và **NGINX Gateway Fabric** đứng sau **Azure Standard Load Balancer**.
- **Không nằm trong phạm vi:** HPA, service mesh, HA database/broker hay multi-region. Không gộp kết quả đo trên AKS với baseline Docker Compose.

---

## 1. Ngân sách tài nguyên & kết nối PostgreSQL

| Workload | Replicas | CPU req / limit | RAM req / limit | `DB_MAX_OPEN_CONNS` | Tổng kết nối DB tối đa |
| --- | --- | --- | --- | --- | --- |
| `salescale-api` | 2 | 250m / 1000m | 256Mi / 512Mi | 5 / pod | 10 |
| `salescale-expiry-worker` | 1 | 100m / 500m | 128Mi / 256Mi | 4 | 4 |
| `salescale-outbox-publisher` | 1 | 100m / 500m | 128Mi / 256Mi | 4 | 4 |
| `salescale-notification-worker` | 1 | 100m / 500m | 128Mi / 256Mi | 4 | 4 |
| `salescale-frontend` | 2 | 50m / 250m | 64Mi / 128Mi | — | 0 |
| `redis` + `rabbitmq` (đơn node) | 1 + 1 | 250m / 1000m | 384Mi / 704Mi | — | 0 |
| **Tổng** | | | | | **22 kết nối** |

*(Phù hợp với PostgreSQL Flexible Server tier Burstable B1ms/B2s có `max_connections >= 50`.)*

---

## 2. Tạo tài nguyên Azure (gợi ý tiết kiệm chi phí)

```bash
export RG="rg-salescale-demo"
export LOC="southeastasia"
export ACR="salescaleacr$RANDOM"
export AKS="aks-salescale"
export PG="pg-salescale-$RANDOM"

az group create --name "$RG" --location "$LOC"
az acr create --resource-group "$RG" --name "$ACR" --sku Basic
az aks create --resource-group "$RG" --name "$AKS" \
  --node-count 2 --node-vm-size Standard_B2s \
  --attach-acr "$ACR" --generate-ssh-keys
az aks get-credentials --resource-group "$RG" --name "$AKS" --overwrite-existing

# PostgreSQL Flexible Server (tạo mật khẩu mạnh, không lưu vào repo)
az postgres flexible-server create --resource-group "$RG" --name "$PG" \
  --location "$LOC" --sku-name Standard_B1ms --tier Burstable --version 17 \
  --storage-size 32 --admin-user salescale --admin-password "<STRONG_PASSWORD>" \
  --database-name salescale
```

---

## 3. Cài đặt NGINX Gateway Fabric

```bash
kubectl kustomize "https://github.com/nginx/nginx-gateway-fabric/config/crd/gateway-api/standard?ref=v1.6.2" | kubectl apply -f -
helm install ngf oci://ghcr.io/nginx/charts/nginx-gateway-fabric \
  --create-namespace -n nginx-gateway --wait
```

---

## 4. Build, push image và tạo Secret (ngoài Git)

```bash
export TAG="$(git rev-parse --short HEAD)"
az acr login --name "$ACR"

docker build -t "$ACR.azurecr.io/salescale-backend:$TAG" ./app/backend
docker push "$ACR.azurecr.io/salescale-backend:$TAG"

docker build -t "$ACR.azurecr.io/salescale-frontend:$TAG" ./app/frontend
docker push "$ACR.azurecr.io/salescale-frontend:$TAG"

kubectl apply -f deploy/aks/namespace.yaml

# Tạo secret ngoài Git (không commit secret thật)
kubectl create secret generic salescale-secrets -n salescale \
  --from-literal=DATABASE_URL="postgres://salescale:<STRONG_PASSWORD>@${PG}.postgres.database.azure.com:5432/salescale?sslmode=require" \
  --from-literal=RABBITMQ_URL="amqp://salescale:<RMQ_PASSWORD>@rabbitmq:5672/scalingsale" \
  --from-literal=RABBITMQ_DEFAULT_USER="salescale" \
  --from-literal=RABBITMQ_DEFAULT_PASS="<RMQ_PASSWORD>" \
  --from-literal=PAYMENT_SIMULATOR_SECRET="<RANDOM_32_BYTE_SECRET>"

# Tạo TLS secret cho HTTPS Gateway (bắt buộc để cookie Secure & CSRF hoạt động trên trình duyệt)
kubectl create secret tls salescale-tls -n salescale --cert=fullchain.pem --key=privkey.pem
```

---

## 5. Chạy migration và triển khai manifest

Thay `REPLACE_ME_ACR` và `REPLACE_ME_DOMAIN` trong bản sao làm việc (hoặc dùng `kustomize edit set image`):

```bash
# 1. Áp dụng ConfigMap + chạy Job migration trước khi khởi động API
kubectl apply -f deploy/aks/configmap.yaml
sed "s|REPLACE_ME_ACR.azurecr.io/salescale-backend:latest|${ACR}.azurecr.io/salescale-backend:${TAG}|g" \
  deploy/aks/migrate-job.yaml | kubectl apply -f -
kubectl wait -n salescale --for=condition=complete job/salescale-migrate --timeout=120s
kubectl logs -n salescale job/salescale-migrate

# 2. Triển khai toàn bộ workload (API có initContainer schema-check)
kubectl apply -k deploy/aks/
kubectl rollout status -n salescale deployment/salescale-api --timeout=180s
kubectl rollout status -n salescale deployment/salescale-frontend --timeout=120s
kubectl get pods,svc,gateway,httproute -n salescale
```

---

## 6. Danh sách kiểm tra nghiệm thu sau deploy

1. **Readiness & HTTPS:** `curl -fsS https://<DOMAIN>/api/health/ready` trả `{"status":"service up"}`.
2. **Bảo vệ `/metrics`:** `curl -i https://<DOMAIN>/metrics` không trả metric nội bộ (404).
3. **Cookie `Secure` & CSRF:** đăng nhập trên trình duyệt qua HTTPS, kiểm tra cookie phiên có `HttpOnly; Secure; SameSite=Lax`, thêm giỏ và đặt đơn thành công.
4. **Nhiều pod API & thông báo:** đặt đơn, kiểm tra log 2 pod `salescale-api` nhận tải và hộp thông báo (`/notifications`) nhận sự kiện từ `outbox-publisher` + `notification-worker`.
5. **Graceful shutdown:** chạy `kubectl rollout restart deployment/salescale-api -n salescale` trong lúc gửi tải nhẹ và xác nhận không phát sinh lỗi mất đơn đã commit.

---

## 7. Dọn dẹp tài nguyên sau demo (kiểm soát chi phí)

Ghi lại thời gian sử dụng, cấu hình SKU và chi phí ước tính, sau đó xóa toàn bộ resource group khi kết thúc buổi demo/đo:

```bash
az group delete --name "$RG" --yes --no-wait
```
