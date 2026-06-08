// Package db wraps pgxpool construction and bundles the sqlc-generated query
// surface in one struct. Handlers depend on *db.DB, not directly on *pgxpool —
// that lets us add cross-cutting concerns (tracing, retries) without rewriting
// every callsite.
package db

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/mekari/calculation-engine/server/internal/db/gen"
)

// DB wraps the pgx pool together with the sqlc-generated Queries. Handlers
// embed/use this; tests can build one against a dockertest container.
type DB struct {
	Pool *pgxpool.Pool
	Q    *gen.Queries
}

// NewPool builds a pgxpool from a DATABASE_URL connection string. It pings
// the database before returning — boot fails fast on misconfigured creds.
func NewPool(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	// Conservative defaults — beta-scale traffic doesn't need more. Operators
	// can tune via env later; the goal here is to never exhaust connections in
	// dev or CI.
	cfg.MaxConns = 20
	cfg.MinConns = 1
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute
	cfg.HealthCheckPeriod = 30 * time.Second

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("open pgxpool: %w", err)
	}
	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	return pool, nil
}

// New wraps an existing pool. Tests use this with a dockertest-backed pool.
func New(pool *pgxpool.Pool) *DB {
	return &DB{Pool: pool, Q: gen.New(pool)}
}
