// Package main is the entry point for the calculation engine HTTP server.
//
// The binary serves two API surfaces from one process (see CLAUDE.md §2):
//   - Configuration API   under /v1/...               (internal, used by the Next.js client)
//   - External API        under /v1/integration/...   (public, used by other systems)
//
// This file is intentionally thin: it wires config -> pgxpool -> router and starts the
// HTTP server. Domain logic lives in internal/. Handlers, validation, the engine, and
// persistence are added per .claude/agents/backend-engineer.md.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/mekari/calculation-engine/server/internal/api"
	"github.com/mekari/calculation-engine/server/internal/api/config"
	"github.com/mekari/calculation-engine/server/internal/api/integration"
	appconfig "github.com/mekari/calculation-engine/server/internal/config"
	"github.com/mekari/calculation-engine/server/internal/db"
	"github.com/mekari/calculation-engine/server/internal/utils"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "fatal: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := appconfig.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	logger := utils.NewLogger(cfg.Env, cfg.LogLevel)
	slog.SetDefault(logger)

	// Build the pgx pool up front so boot fails fast on bad creds. The pool is
	// shared across all handlers; pgxpool is goroutine-safe.
	bootCtx, bootCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer bootCancel()
	pool, err := db.NewPool(bootCtx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("open database: %w", err)
	}
	defer pool.Close()
	database := db.New(pool)

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(utils.SlogRequestLogger(logger))
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(cfg.HTTPRequestTimeout))
	// Cap request bodies so a malformed client can't exhaust memory by sending
	// a multi-gigabyte payload. The cap (1 MiB) is generous: a rule tree, a
	// variable set, and a record_list payload comfortably fit; anything larger
	// is almost certainly an attack or a misconfiguration.
	r.Use(api.MaxBytesMiddleware(api.DefaultMaxBodyBytes))

	// Liveness: process-up only. No external dependencies — answers true even
	// when Postgres is down (orchestrator uses readiness for traffic gating).
	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	// Readiness: pings the database. Returns 503 when the DB is unreachable so
	// load balancers stop sending traffic until the dependency recovers.
	r.Get("/readyz", func(w http.ResponseWriter, req *http.Request) {
		ctx, cancel := context.WithTimeout(req.Context(), 2*time.Second)
		defer cancel()
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if err := pool.Ping(ctx); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"status":"not-ready","error":"database unavailable"}`))
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ready"}`))
	})

	r.Route("/v1", func(r chi.Router) {
		// Configuration API (internal): variables, definitions, case-types.
		r.Mount("/", config.NewRouter(config.Deps{DB: database}))

		// External Integration API (public): list rules, get rule detail, evaluate.
		r.Mount("/integration", integration.NewRouter(database))
	})

	addr := ":" + cfg.HTTPPort
	srv := &http.Server{
		Addr:              addr,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       cfg.HTTPRequestTimeout,
		WriteTimeout:      cfg.HTTPRequestTimeout + 5*time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		logger.Info("http server starting", "addr", addr, "env", cfg.Env)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case <-ctx.Done():
		logger.Info("shutdown signal received")
	case err := <-errCh:
		if err != nil {
			return fmt.Errorf("http server: %w", err)
		}
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("http shutdown: %w", err)
	}
	logger.Info("http server stopped cleanly")
	return nil
}
