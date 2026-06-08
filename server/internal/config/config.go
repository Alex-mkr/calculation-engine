// Package config loads and validates runtime configuration from environment variables.
//
// All required env vars are listed in .env.example at the repo root. Boot fails fast
// if a required var is missing or malformed — silent defaults hide misconfiguration.
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"time"
)

// Env values.
const (
	EnvDev  = "dev"
	EnvTest = "test"
	EnvProd = "prod"
)

// Config is the validated, immutable runtime configuration.
type Config struct {
	Env                string
	LogLevel           string
	HTTPPort           string
	HTTPRequestTimeout time.Duration

	DatabaseURL string

	// Engine bounds — protect against pathological definitions (see README §17).
	MaxRuleTreeDepth int
	MaxRuleTreeNodes int
}

// Load reads configuration from the process environment and validates it.
func Load() (Config, error) {
	cfg := Config{
		Env:                getenv("APP_ENV", EnvDev),
		LogLevel:           getenv("LOG_LEVEL", "info"),
		HTTPPort:           getenv("HTTP_PORT", "8080"),
		HTTPRequestTimeout: 30 * time.Second,
		DatabaseURL:        os.Getenv("DATABASE_URL"),
		MaxRuleTreeDepth:   32,
		MaxRuleTreeNodes:   1000,
	}

	if v := os.Getenv("HTTP_REQUEST_TIMEOUT"); v != "" {
		d, err := time.ParseDuration(v)
		if err != nil {
			return Config{}, fmt.Errorf("HTTP_REQUEST_TIMEOUT %q: %w", v, err)
		}
		cfg.HTTPRequestTimeout = d
	}

	if v := os.Getenv("MAX_RULE_TREE_DEPTH"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n <= 0 {
			return Config{}, fmt.Errorf("MAX_RULE_TREE_DEPTH %q: must be positive integer", v)
		}
		cfg.MaxRuleTreeDepth = n
	}

	if v := os.Getenv("MAX_RULE_TREE_NODES"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n <= 0 {
			return Config{}, fmt.Errorf("MAX_RULE_TREE_NODES %q: must be positive integer", v)
		}
		cfg.MaxRuleTreeNodes = n
	}

	if err := cfg.validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

func (c Config) validate() error {
	switch c.Env {
	case EnvDev, EnvTest, EnvProd:
	default:
		return fmt.Errorf("APP_ENV %q: must be one of dev|test|prod", c.Env)
	}
	if c.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}
	if c.HTTPPort == "" {
		return errors.New("HTTP_PORT is required")
	}
	return nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
