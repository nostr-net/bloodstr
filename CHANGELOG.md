# Changelog

## Unreleased

- NIP-50 search matches the same fields in every store, in `Filter.Matcher` and in live relay
  delivery: the content and the `title`, `description`, `subject` and `name` tags. An empty
  search matches nothing.
- NIP-14 subjects, NIP-27 mentions, NIP-36 content warnings, NIP-78 application data, NIP-84
  highlights and NIP-92 `imeta` attachments.

First version:

- Events, keys, tags, filters, relay messages and 50+ NIPs.
- A client for many relays with outbox routing and syncing (NIP-77), natively and in browsers.
- A relay to embed in programs and tests.
- Event stores in memory, SQLite and LMDB; outbox stores in memory and SQLite.
- Signers: keys in memory, remote (NIP-46) and browser extensions (NIP-07), also for native programs.
- Nostr Wallet Connect (NIP-47), both sides, and a Blossom client.
