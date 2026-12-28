# Contributing

You need Blood 0.0.25 (`BLOOD_VERSION` in [ci.yml](.github/workflows/ci.yml)); run `blood pkg fetch` once after cloning.

## Checks

| Command | Does |
|---|---|
| `just precommit` | `blood check`, `blood lint`, `blood test`: all have to be clean |
| `just check-external` | Checks every package as a dependency of a program outside this repository, where Blood is stricter |
| `just check-wasm` | Builds the WebAssembly packages and runs them; needs `wasm-ld`, Node 22 and Bun with JSPI |

GitHub runs the first two for pull requests to `main` that change code. The WebAssembly job runs only when started
by hand. Run `just check-wasm` when a change can affect WebAssembly.

While you work on one package, `blood test pkg/nostr/client` is enough. Many tests use virtual time and simulated
sockets. Use `--skip-tag live` to skip the loopback tests tagged `live`.

## Conventions

[Blood's style guide](https://github.com/anomalyco/blood/blob/HEAD/docs/style.md) applies. What this library adds:

- **Names.** `nostr.nipNN` is the one place where a number is a name: it is the word everybody uses for it. Nothing
  inside repeats it: `nostr.nip19.Profile`, not `Nip19Profile`.
- **Records.** A NIP is a record with `to_draft` and `parse`. Options are fields with defaults, passed by label; there
  are no builders.
- **Absence and refusal.** `Option` says that something is absent. Text from outside that breaks the NIP fails with a
  variant of the module's `Error`; what a NIP tells clients to ignore is ignored.
- **Services** stand at the borders of a program: signer, store, relays, transport. Add an operation only if an
  implementation has to provide it, and a function over the service otherwise.
- **Secrets** are linear and never implement `std.Json`; `Show` prints `<REDACTED>`. Compare them in constant time.
- **Packages** split where capabilities, foreign calls or optional dependencies do. `nostr` itself stays free of
  sockets and files.
- **Interoperability is the contract.** JSON, IDs, ciphertexts and database files are those of the NIPs and of the
  original engines. When the text of a NIP and other software disagree, follow the NIP and say so in a comment.
- **Tests** check what a user can observe. Take vectors from the NIPs, and use `verify` for properties.

## Adding a NIP

1. Put `nipNN.blood` and `nipNN_tests.blood` into the folder of `pkg/nostr/nips/` that fits.
2. Start the file with the NIP's title and URL.
3. Add the NIP to the list in the [README](README.md) and the [changelog](CHANGELOG.md).

## Changes of the wire or file formats

Say in the pull request which other implementation you compared with, and add its output as a test vector.
