# negentropy

Range-based set reconciliation ([negentropy](https://github.com/hoytech/negentropy) protocol version 1), the algorithm behind NIP-77 syncing, in pure Blood (`caps: []`). Two sides each hold a set of 32-byte ids with timestamps and exchange messages until the side that started knows which ids it has that the other lacks, and which it lacks. It reads and writes messages; the caller carries them.

## Example

```blood
priv fn example() fails { negentropy.Error } {
    let ours = negentropy.Storage.from_items([negentropy.Item { timestamp: 1, id: negentropy.Id { bytes: [1; 32] } }])
    let theirs = negentropy.Storage.from_items([negentropy.Item { timestamp: 2, id: negentropy.Id { bytes: [2; 32] } }])

    let client = negentropy.Initiator.new(move ours)?
    let server = negentropy.Responder.new(move theirs, .Some(60_000))?
    let difference = negentropy.Difference {}
    let message = client.initiate()
    loop {
        let answer = server.reply(message)?
        let .Some(next) = client.reconcile(answer, mut difference)? else { break }
        message = next
    }
    assert difference.have.len() == 1
    assert difference.need.len() == 1
}
```

| Entry | Does |
|---|---|
| `Storage.from_items(items)` | the set of one side, ordered, duplicates removed |
| `Initiator.new(storage, frame_limit: .None)` | the side that learns the difference |
| `Initiator.initiate()` | the first message |
| `Initiator.reconcile(answer, mut difference)` | the next message, or none when done |
| `Responder.new(storage, frame_limit: .None)` | the side that answers |
| `Responder.reply(message)` | the answer |

## Contract

- A frame limit bounds the bytes of each message and is at least 4096. A cut answer is continued in later rounds, which can report an id a second time.
- A message of the peer that cannot be read is a `negentropy.Error`; no input traps. Without a frame limit the size of an answer grows with the difference.
- The storage is fixed for the life of a session. Build a new one to reconcile a changed set. Neither side accepts items with timestamp `std.u64.MAX`: NIP-77 reserves it for infinity.

## License

See [LICENSE](../../LICENSE) and [THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md).
