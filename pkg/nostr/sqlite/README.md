# nostr.sqlite

An event store (`nostr.Store`) and an outbox store (`nostr.Outbox`, which relays each key uses), each in a SQLite file. The files are compatible with those of rust-nostr's SQLite stores.

The shared tables and schema versions are unchanged. Separate tables keep deletion requests for unseen events, the time through which a vanish request applies, and the IDs of relay lists. One added index on `events` lists the events that name an expiration. Other implementations that do not maintain these records cannot enforce those rules. A vanished key with no recorded cutoff stays blocked.

## Example

```blood
/// Saves a note and returns what a query by its author finds.
priv fn save_and_query(keys: nostr.Keys) -> Vec<nostr.Event>
    needs { nostr.Store, std.sys.Clock, std.sys.Random } fails { nostr.Error, nostr.Store.Error }
{
    let note = nostr.Draft { kind: .TextNote, content: "hello" }
    let _ = nostr.Store.save(note.sign(keys)?)?
    nostr.Store.query(nostr.Filter { authors: .Some([keys.public_key()]) })?
}

provide { nostr.sqlite.Open("events.sqlite") } { save_and_query(keys)? }
```

| Layer | Provides |
|---|---|
| `nostr.sqlite.Open(path)` | `nostr.Store` in a file |
| `nostr.sqlite.OpenWith(path, options)` | the same with `relay_url`, `apply_deletions` or `apply_vanish_requests` |
| `nostr.sqlite.Memory` | `nostr.Store` in a new database in memory |
| `nostr.sqlite.Outbox(path)` | `nostr.Outbox` in a file of its own |
| `nostr.sqlite.OutboxWith(path, options)` | the same with `fresh_for` |

Options are passed as labels: `nostr.sqlite.OpenWith(path, relay_url: .Some(url))`. Search (NIP-50) finds a substring of the content or of a `title`, `description`, `subject` or `name` tag, ignoring case. Events with `created_at` of 0 or above 2^63-1 do not fit the file format and are refused.

## License

MIT, see [LICENSE](../../../LICENSE).
