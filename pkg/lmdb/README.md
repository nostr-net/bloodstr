# lmdb

LMDB in pure Blood: a memory-mapped B+tree store with one writer and any number of readers, ACID transactions, named databases, sorted multi-values and cursors. It reads and writes the data and lock files of the C library (LMDB 0.9, 64-bit little-endian). No C, no FFI. Package `caps: [.Clock, .Fs, .Process]`.

## Example

```blood
priv fn example(directory: str) needs { std.sys.Fs, std.sys.Process, std.sys.Clock } fails { lmdb.Error } {
    let env = lmdb.Env.open(directory, max_dbs: 4)?
    defer env.close()
    env.write { mut w =>
        let names = w.create_db("names")?
        w.put(names, "alice", "1")?
        w.put(names, "bob", "2")?
    }?
    env.read { t =>
        let names = t.open_db("names")?
        assert t.get(names, "alice")?.is_some()
        let c = t.cursor(names, from: .Some(b"b"))
        defer c.close()
        while c.next(t)? is .Some(entry) { assert entry.value.len() == 1 }
    }?
}
```

## Design

- **Two transaction types.** A `ReadTxn` is a snapshot and can only read. The one `WriteTxn` changes the database and ends in `commit` or `abort`; it reads through `as_read`, which includes its own uncommitted changes. `env.read` and `env.write` run a closure in one and end it.
- **Borrowed reads.** Keys and values are views into the mapping (or the writer's dirty pages), valid while the transaction is borrowed. Nothing is copied.
- **Typed databases.** A `Db` holds one value per key, a `MultiDb` a sorted set of values under each key; a database opens only as the kind it was created. Keys and values are ordered by bytes, reversed bytes or unsigned integers, recorded in the file, or by a comparator given with `ordered_by`, which the program applies every time.
- **Cursors** walk a database both ways, optionally between `from` (inclusive) and `to` (exclusive), and keep their place while the writer changes it.
- **C processes.** Reading beside a C writer is fully supported. Blood cannot take C's writer mutex, so writing fails `Busy` while a C process has the environment open (`Locking.ForeignReaders` allows C readers).
- **Damaged files** fail `Corrupted` or `NotLmdb`; they never trap.

## API

| item | meaning |
|---|---|
| `Env.open` / `share` / `close` | lifecycle; `Options`: `map_size`, `max_dbs`, `max_readers`, `access`, `durability`, `layout`, `locking` |
| `Env.read` / `write` / `try_write` / `begin_read` / `begin_write` | transactions |
| `Env.sync` / `stat` / `info` / `set_map_size` / `reload_map_size` | maintenance |
| `ReadTxn.main_db` / `open_db` / `open_multi_db` | existing databases |
| `ReadTxn.get` / `len` / `stat` / `cursor` / `id` / `close` | reads |
| `WriteTxn.create_db` / `create_multi_db` / `remove_db` / `clear` | databases |
| `WriteTxn.put` (`PutMode`: `Replace`, `New`, `Append`) / `delete` / `delete_value` | writes |
| `WriteTxn.commit` / `abort` / `as_read` | ending a write |
| `Cursor.first` / `last` / `next` / `prev` / `seek` / `find` / `current` | walking keys |
| `Cursor.next_key` / `prev_key` / `first_value` / `last_value` / `next_value` / `prev_value` / `seek_value` / `find_value` / `value_count` | multi-values |
| `Cursor.delete` / `delete_key` / `close` | |

Keys are 1 to 511 bytes (`MAX_KEY_LEN`), and so are the values of a `MultiDb`. Other values are at most 4 GiB minus one byte. `map_size` bounds the data file and `max_dbs` the named databases, both defaulting as in C. The file grows in steps of at least 1 MiB, so it is longer than its pages by a hole that C LMDB ignores.

## Tests

```sh
blood test pkg/lmdb
```

## License

See [LICENSE](../../LICENSE) and [THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md).
