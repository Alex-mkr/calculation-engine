// Package main is the entry point for the calculation engine HTTP server.
//
// The binary serves two API surfaces from one process (see CLAUDE.md §2):
//   - Configuration API   under /v1/...               (internal, used by the Next.js client)
//   - External API        under /v1/integration/...   (public, used by other systems)
//
// This file is intentionally thin: it wires config -> pgxpool -> router and starts the
// HTTP server. Domain logic lives in internal/. Handlers, validation, the engine, and
// persistence are added by the backend-engineer agent per .claude/agents/backend-engineer.md.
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

	"github.com/mekari/calculation-engine/server/internal/config"
	"github.com/mekari/calculation-engine/server/internal/observability"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "fatal: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	logger := observability.NewLogger(cfg.Env, cfg.LogLevel)
	slog.SetDefault(logger)

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(observability.SlogRequestLogger(logger))
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(cfg.HTTPRequestTimeout))

	// Liveness + readiness. Liveness is process-up; readiness will gain DB checks
	// when the backend-engineer agent wires the pgxpool.
	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})
	r.Get("/readyz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ready"}`))
	})

	// v1 surfaces. Route mounts are placeholders; handlers are added in
	// server/internal/api/{config,integration} by the backend-engineer agent.
	r.Route("/v1", func(r chi.Router) {
		// Configuration API (internal): variables, definitions, case-types.
		// r.Mount("/", configapi.NewRouter(deps))

		// External Integration API (public): list, detail, evaluate.
		// r.Mount("/integration", integrationapi.NewRouter(deps))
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
