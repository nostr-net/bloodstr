# nostr.lmdb

An event store (`nostr.Store`) in LMDB files, on the pure Blood `lmdb` package. The files are compatible with those of rust-nostr's LMDB store.

## Example

```blood
priv fn example(keys: nostr.Keys) needs { nostr.Store, std.sys.Clock, std.sys.Random }
    fails { nostr.Error, nostr.Store.Error }
{
    let note = nostr.Draft { kind: .TextNote, content: "hello" }
    assert nostr.Store.save(note.sign(keys)?)?.is_stored()
    assert nostr.Store.count(nostr.Filter { kinds: .Some([.TextNote]) })? == 1
}

provide { nostr.lmdb.Open("db") } { example(keys)? }
```

`nostr.lmdb.Open(path)` creates the directory when it is missing. `nostr.lmdb.OpenWith(path, options)` takes options as labels (`map_size: ..`): `map_size` (size limit of the data file, 32 GiB), `max_readers` (126), `relay_url`, `apply_deletions`, `apply_vanish_requests`.

Reads run in parallel on snapshots. Writes are committed in groups: while one call commits, the writes of the other tasks queue up and are committed together. Search (NIP-50) finds a substring of the content or of a `title`, `description`, `subject` or `name` tag, ignoring ASCII case. A deletion request for an identifier of more than 476 bytes cannot be recorded in the file format and is refused.

## License

MIT, see [LICENSE](../../../LICENSE).
