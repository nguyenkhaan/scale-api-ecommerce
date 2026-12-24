# Backend image for the benchmark lab and container runs: every command in one image, picked by the entrypoint.
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/ \
    ./cmd/api ./cmd/expiry-worker ./cmd/outbox-publisher ./cmd/notification-worker \
    ./cmd/migrate ./cmd/schema-check ./cmd/seed ./cmd/bench-seed ./cmd/verify-invariants

FROM alpine:3.22
# tzdata: the store time zone is resolved by name at runtime.
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H -u 10001 app
COPY --from=build /out/ /usr/local/bin/
USER app
EXPOSE 4000
ENTRYPOINT ["api"]
