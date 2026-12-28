#!/usr/bin/env just --justfile

[private]
default:
    @just --list

# Execute the pre-commit checks
precommit: check lint test

# Execute continuous integration (CI) checks
ci: check lint test check-external check-wasm

# Type check and ownership check of every package
check:
    @blood check

# Soundness, style and dead-code lints
lint:
    @blood lint

# Run every test
test *args:
    @blood test {{ args }}

# Build the packages that support WebAssembly
check-wasm:
    @node tools/wasm/check.mjs
    @bun tools/wasm/signer.mjs
    @bun test ./tools/wasm/sdk.test.mjs ./pkg/nostr/browser/glue.test.mjs
    @bun tools/wasm/sdk.mjs

# Check the packages as dependencies of a program outside this repository
check-external:
    @blood run check_external.main
