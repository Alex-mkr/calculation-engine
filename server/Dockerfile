# syntax=docker/dockerfile:1.7

# ─── Base ───────────────────────────────────────────────────────────────────
FROM golang:1.23-alpine AS base
WORKDIR /src
RUN apk add --no-cache git ca-certificates
ENV CGO_ENABLED=0 \
    GOFLAGS=-trimpath

# ─── Dev (hot reload via Air) ───────────────────────────────────────────────
FROM base AS dev
RUN go install github.com/air-verse/air@latest \
 && go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
COPY go.mod ./
RUN go mod download
EXPOSE 8080
# Source is bind-mounted in docker-compose.dev.yml; Air picks up changes.
CMD ["air", "-c", ".air.toml"]

# ─── Builder (prod) ─────────────────────────────────────────────────────────
FROM base AS builder
COPY go.mod ./
RUN go mod download
COPY . .
RUN go build -ldflags="-s -w" -o /out/server ./cmd/server

# ─── Prod (distroless, non-root) ────────────────────────────────────────────
FROM gcr.io/distroless/static-debian12:nonroot AS prod
WORKDIR /app
COPY --from=builder /out/server /app/server
COPY --from=builder /src/migrations /app/migrations
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app/server"]
