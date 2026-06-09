package api

import "net/http"

// DefaultMaxBodyBytes is the request-body cap applied by MaxBytesMiddleware
// when no explicit limit is supplied. 1 MiB is generous enough for any
// realistic rule tree + record_list payload while small enough that a
// malformed or hostile client can't exhaust memory with a giant body.
const DefaultMaxBodyBytes int64 = 1 << 20 // 1 MiB

// MaxBytesMiddleware wraps every incoming request body with
// http.MaxBytesReader so handlers that call io.ReadAll / json.Decoder.Decode
// never read more than `limit` bytes. Over-limit reads surface as a normal
// decode error which the existing INVALID_JSON branch reports as 400.
//
// If limit <= 0 the middleware uses DefaultMaxBodyBytes.
func MaxBytesMiddleware(limit int64) func(http.Handler) http.Handler {
	if limit <= 0 {
		limit = DefaultMaxBodyBytes
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Body != nil {
				r.Body = http.MaxBytesReader(w, r.Body, limit)
			}
			next.ServeHTTP(w, r)
		})
	}
}
