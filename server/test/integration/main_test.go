//go:build integration

// Package integration_test holds the docker-backed end-to-end tests for the
// HTTP surfaces. The build tag keeps these tests out of the default `go test
// ./...` run — they require a working Docker daemon and ~10s of setup per
// binary run.
//
// One Postgres 16 container is shared across every test in the binary; tests
// call truncate(t) between scenarios for isolation. See backend-engineer.md
// "No DB mocks" — this harness is the reason that rule is realistic.
package integration_test

import (
	"context"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ory/dockertest/v3"
	"github.com/ory/dockertest/v3/docker"

	calcdb "github.com/mekari/calculation-engine/server/internal/db"
)

// testEnv is the package-level handle wired by TestMain.
var testEnv struct {
	pool     *pgxpool.Pool
	database *calcdb.DB
	resource *dockertest.Resource
	dockPool *dockertest.Pool
	dsn      string
}

// TestMain spins one Postgres container per test binary, runs migrations once,
// and exposes a *pgxpool.Pool via testEnv. After all tests run, the container
// is purged.
//
// Per-test isolation is achieved by calling truncate(t) — much faster than
// dropping/recreating the schema for every case.
func TestMain(m *testing.M) {
	code, err := runTests(m)
	if err != nil {
		log.Printf("integration setup failed: %v", err)
		os.Exit(1)
	}
	os.Exit(code)
}

func runTests(m *testing.M) (int, error) {
	pool, err := dockertest.NewPool("")
	if err != nil {
		return 0, fmt.Errorf("connect to docker: %w", err)
	}
	if err := pool.Client.Ping(); err != nil {
		return 0, fmt.Errorf("ping docker: %w", err)
	}
	testEnv.dockPool = pool

	resource, err := pool.RunWithOptions(&dockertest.RunOptions{
		Repository: "postgres",
		Tag:        "16-alpine",
		Env: []string{
			"POSTGRES_USER=calc",
			"POSTGRES_PASSWORD=calc",
			"POSTGRES_DB=calc_test",
			"listen_addresses=*",
		},
	}, func(c *docker.HostConfig) {
		// Auto-remove on container stop so leaked containers don't accumulate
		// across local runs.
		c.AutoRemove = true
		c.RestartPolicy = docker.RestartPolicy{Name: "no"}
	})
	if err != nil {
		return 0, fmt.Errorf("run postgres container: %w", err)
	}
	testEnv.resource = resource

	// Tell docker to garbage-collect the container after 5 minutes in case the
	// test process is killed abruptly.
	if err := resource.Expire(300); err != nil {
		log.Printf("warn: could not set container expiration: %v", err)
	}

	hostPort := resource.GetPort("5432/tcp")
	testEnv.dsn = fmt.Sprintf("postgres://calc:calc@localhost:%s/calc_test?sslmode=disable", hostPort)

	// Wait for the database to accept connections. dockertest's Retry runs the
	// closure with backoff until nil error or timeout.
	pool.MaxWait = 60 * time.Second
	var pgPool *pgxpool.Pool
	if err := pool.Retry(func() error {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		p, err := pgxpool.New(ctx, testEnv.dsn)
		if err != nil {
			return err
		}
		if err := p.Ping(ctx); err != nil {
			p.Close()
			return err
		}
		pgPool = p
		return nil
	}); err != nil {
		_ = pool.Purge(resource)
		return 0, fmt.Errorf("postgres did not become ready: %w", err)
	}
	testEnv.pool = pgPool
	testEnv.database = calcdb.New(pgPool)

	// Run migrations from server/migrations against the live container.
	if err := applyMigrations(context.Background(), testEnv.pool, migrationsDir()); err != nil {
		pgPool.Close()
		_ = pool.Purge(resource)
		return 0, fmt.Errorf("apply migrations: %w", err)
	}

	code := m.Run()

	pgPool.Close()
	if err := pool.Purge(resource); err != nil {
		log.Printf("warn: could not purge postgres container: %v", err)
	}
	return code, nil
}

// migrationsDir resolves the absolute path of server/migrations regardless of
// where `go test` was invoked. Uses runtime.Caller so it works from `cd
// server/test/integration && go test` and from `cd server && go test ./...`.
func migrationsDir() string {
	_, file, _, _ := runtime.Caller(0)
	// /server/test/integration/main_test.go → /server/migrations
	return filepath.Clean(filepath.Join(filepath.Dir(file), "..", "..", "migrations"))
}

// applyMigrations executes every *.up.sql file in dir in lexical order, in a
// single transaction so a partial schema never reaches a test. We avoid
// pulling in golang-migrate here — the up-files for this slice are minimal
// and dependency-free.
func applyMigrations(ctx context.Context, pool *pgxpool.Pool, dir string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return fmt.Errorf("read migrations dir %s: %w", dir, err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	for _, e := range entries {
		name := e.Name()
		if e.IsDir() {
			continue
		}
		if filepath.Ext(name) != ".sql" {
			continue
		}
		if !endsWith(name, ".up.sql") {
			continue
		}
		path := filepath.Join(dir, name)
		sqlBytes, err := os.ReadFile(path)
		if err != nil {
			return fmt.Errorf("read %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, string(sqlBytes)); err != nil {
			return fmt.Errorf("apply %s: %w", name, err)
		}
	}
	return tx.Commit(ctx)
}

func endsWith(s, suffix string) bool {
	return len(s) >= len(suffix) && s[len(s)-len(suffix):] == suffix
}

// truncate resets every table touched by the test suite. Called at the top of
// each test (defer-friendly) so per-test state never leaks. RESTART IDENTITY
// + CASCADE keeps sequences and FK rows in sync.
//
// Add new tables to this call when they land — a forgotten table is a flaky
// test waiting to happen.
func truncate(t *testing.T) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	const stmt = `TRUNCATE
		variable_record_field,
		variable_option,
		variable,
		definition_dependency,
		definition_version,
		definition,
		case_type_value,
		case_type
		RESTART IDENTITY CASCADE`
	if _, err := testEnv.pool.Exec(ctx, stmt); err != nil {
		t.Fatalf("truncate: %v", err)
	}
}

// withTx runs fn inside a transaction so a test can stage rows independently
// of the request pipeline (e.g. inserting a definition_variable to test the
// "in use" delete path).
func withTx(t *testing.T, fn func(pgx.Tx)) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	tx, err := testEnv.pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin tx: %v", err)
	}
	defer func() {
		if err := tx.Commit(ctx); err != nil {
			t.Fatalf("commit tx: %v", err)
		}
	}()
	fn(tx)
}
