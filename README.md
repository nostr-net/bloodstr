# bloodstr

A [Nostr](https://github.com/nostr-protocol/nostr) library for [Blood](https://blood-lang.org): events, keys and 50+
NIPs, a client for many relays, a relay to embed, event stores, signers, Blossom and Nostr Wallet Connect.

It is Blood all the way down: signatures, ciphers, TLS 1.2, WebSocket and LMDB are packages of this repository, not
bindings. The only foreign calls are libc's `getpeername`, for a relay that wants client addresses, and the
page's `WebSocket` and `window.nostr` in the browser.

> [!WARNING]
> **bloodstr is early and its cryptography is unaudited. Do not trust it with keys you cannot afford to lose. The API
> will change.**

## Quick start

`nostr` alone covers events, keys and NIPs; `nostr.client` adds the client. Put them in `package.blood`:

```blood
Package {
    name: "hello"
    caps: [.Clock, .Fs, .Net, .Random, .Scheduler, .Stdio]
    deps: [
        Dep { name: "nostr", source: .Git { url: "https://github.com/nostr-net/bloodstr.git", branch: "main", path: "pkg/nostr" }, caps: [.Clock, .Random] }
        Dep { name: "nostr.client", source: .Git { url: "https://github.com/nostr-net/bloodstr.git", branch: "main", path: "pkg/nostr/client" }, caps: [.Clock, .Fs, .Net, .Random, .Scheduler] }
    ]
    grants: [
        Grant { via: ["nostr.client", "schedule"], caps: [.Clock] }
        Grant { via: ["nostr.client", "tls"], caps: [.Fs] }
        Grant { via: ["nostr.client", "wsocket"], caps: [.Clock, .Fs, .Net, .Random] }
        Grant { via: ["nostr.client", "wsocket", "tls.io"], caps: [.Fs, .Net] }
        Grant { via: ["nostr.client", "wsocket", "tls12"], caps: [.Clock, .Fs, .Net, .Random] }
    ]
}
```

`blood pkg lock` fetches them, and names the grants to add when you use more packages. Then, in `main.blood`:

```blood
namespace hello

/// Publishes a note and reads the author's notes back.
fn greet(keys: nostr.Keys) -> Vec<nostr.Event>
    needs { nostr.Relays, std.sys.Clock, std.sys.Random }
    fails { nostr.Error, nostr.Relays.Error } {
    let note = nostr.Draft { kind: .TextNote, content: "Hello from Blood" }.sign(keys)?
    nostr.Relays.publish(note)?
    nostr.Relays.fetch([nostr.Filter { authors: .Some([keys.public_key()]), limit: .Some(10) }])?
}

pub fn main() fails { nostr.Error, nostr.Relays.Error, nostr.client.Error, std.sys.IoError } {
    provide { std.sys.Host, std.tasks.PoolTasks, nostr.client.Defaults } {
        let keys = nostr.Keys.generate()?
        defer keys.wipe()
        nostr.client.run(relays: ["wss://nos.lol"]) { client =>
            provide { nostr.client.Live(client) } {
                for event in greet(keys)? { std.sys.Stdio.write_out("${event.id}: ${event.content}\n")? }
            }
        }?
    }
}

test "greet publishes one note" {
    provide { std.sys.Host, nostr.Relays.Memory } {
        let keys = nostr.Keys.generate()?
        defer keys.wipe()
        let notes = greet(keys)?
        assert notes.len() == 1 && notes[0].content == "Hello from Blood"
    }
}
```

`blood run hello.main` talks to a real relay, `blood test` to none.

Build a program that has to be fast with `blood build --release --lto full`: link-time optimisation takes about
30 % off the time to parse an event and 20 % off the time to serialise one.

[`examples/`](examples) holds one program per topic; in a clone of this repository, `blood run examples.keys.main` runs
one.

## Tests and benchmarks

In a clone, after `blood pkg fetch`:

| Command | Does |
|---|---|
| `blood test` | Every test. `--skip-tag live` leaves out the loopback sockets |
| `blood test pkg/nostr` | The protocol package alone |
| `just precommit` | `blood check`, `blood lint` and `blood test` |
| `blood bench pkg/nostr/bench` | Parse, serialise, verify and match timings |

## How it fits together

- **Records in, records out.** You write a `nostr.Draft`, or a NIP's record such as `nostr.nip23.Article`, and sign it;
  `T.parse(event)` reads the record back. JSON is `std.json`.
- **What the outside world does is a service:** `nostr.Relays` (publish, fetch, subscribe), `nostr.Signer`,
  `nostr.Store`, `nostr.Outbox`. Functions name what they need; `main` decides with `provide` what answers, and a test
  provides something in memory.
- **Connections live in a block.** `nostr.client.run` opens them, and closes them when its body ends. Nothing runs on
  behind your back.
- **Errors** say what went wrong. Most are enums; `Store.Error` and `Outbox.Error` carry a kind and a detail.
  `nostr.Keys` is linear: move it to a signer or wipe it when done.

## Packages

| Package | Purpose |
|---|---|
| [`nostr`](pkg/nostr) | Events, keys, filters, messages, NIPs, the services |
| [`nostr.client`](pkg/nostr/client) | Relay connections, subscriptions, outbox routing, syncing, remote signers (NIP-46), wallets (NIP-47) |
| [`nostr.relay`](pkg/nostr/relay) | A relay to embed in a program or a test |
| [`nostr.sqlite`](pkg/nostr/sqlite), [`nostr.lmdb`](pkg/nostr/lmdb) | `nostr.Store` on disk |
| [`nostr.browser`](pkg/nostr/browser) | The client and `window.nostr` in WebAssembly |
| [`nostr.signer_proxy`](pkg/nostr/signer_proxy) | A browser extension as the signer of a native program |
| [`nostr.blossom`](pkg/nostr/blossom) | Blossom media client |
| [`nostr.pow`](pkg/nostr/pow) | Proof of work on several threads (NIP-13) |
| [`nostr.testing`](pkg/nostr/testing) | Conformance checks for your own `Store` and `Outbox` |

Usable on their own:

| Package | Purpose |
|---|---|
| [`bip340`](pkg/bip340) | secp256k1 Schnorr signatures, ECDH |
| [`bech32`](pkg/bech32) | bech32 and bech32m |
| [`ciphers`](pkg/ciphers) | AES-256-CBC, XChaCha20-Poly1305 |
| [`unicode`](pkg/unicode) | Unicode normalization and lowercase |
| [`negentropy`](pkg/negentropy) | Set reconciliation (NIP-77) |
| [`lmdb`](pkg/lmdb) | LMDB 0.9 databases |
| [`wsocket`](pkg/wsocket) | WebSocket client and server, SOCKS5 |
| [`tls12`](pkg/tls12) | TLS 1.2 client |
| [`http_tls`](pkg/http_tls) | HTTPS transport with TLS 1.2 fallback |

## Limits

- **LMDB files** can be read beside a C writer. By default writes fail with `Busy` while a C process has the
  environment open. The `lmdb` package also has `Locking.ForeignReaders` for use beside C readers.
- **SQLite deletions** can scan events of the same kind, or the whole table for a large batch.
- **LMDB counts** by time alone read every event the first time a process asks, and once again after another
  program has written the files; over a time range they read events while expired ones are stored.
- **In browsers** the client needs JavaScript Promise Integration, and has no proxies.
- **Without an operating system** `nostr` builds for `wasm32-unknown-unknown`; Blood 0.0.25 has no thumbv7 target.

## NIPs

[01](https://github.com/nostr-protocol/nips/blob/master/01.md) · [02](https://github.com/nostr-protocol/nips/blob/master/02.md) · [04](https://github.com/nostr-protocol/nips/blob/master/04.md) · [05](https://github.com/nostr-protocol/nips/blob/master/05.md) · [07](https://github.com/nostr-protocol/nips/blob/master/07.md) · [09](https://github.com/nostr-protocol/nips/blob/master/09.md) · [10](https://github.com/nostr-protocol/nips/blob/master/10.md) · [11](https://github.com/nostr-protocol/nips/blob/master/11.md) ·
[13](https://github.com/nostr-protocol/nips/blob/master/13.md) · [14](https://github.com/nostr-protocol/nips/blob/master/14.md) · [17](https://github.com/nostr-protocol/nips/blob/master/17.md) · [18](https://github.com/nostr-protocol/nips/blob/master/18.md) · [19](https://github.com/nostr-protocol/nips/blob/master/19.md) · [21](https://github.com/nostr-protocol/nips/blob/master/21.md) · [22](https://github.com/nostr-protocol/nips/blob/master/22.md) · [23](https://github.com/nostr-protocol/nips/blob/master/23.md) ·
[24](https://github.com/nostr-protocol/nips/blob/master/24.md) · [25](https://github.com/nostr-protocol/nips/blob/master/25.md) · [27](https://github.com/nostr-protocol/nips/blob/master/27.md) · [30](https://github.com/nostr-protocol/nips/blob/master/30.md) · [32](https://github.com/nostr-protocol/nips/blob/master/32.md) · [34](https://github.com/nostr-protocol/nips/blob/master/34.md) · [35](https://github.com/nostr-protocol/nips/blob/master/35.md) · [36](https://github.com/nostr-protocol/nips/blob/master/36.md) ·
[38](https://github.com/nostr-protocol/nips/blob/master/38.md) · [39](https://github.com/nostr-protocol/nips/blob/master/39.md) · [40](https://github.com/nostr-protocol/nips/blob/master/40.md) · [42](https://github.com/nostr-protocol/nips/blob/master/42.md) · [44](https://github.com/nostr-protocol/nips/blob/master/44.md) · [45](https://github.com/nostr-protocol/nips/blob/master/45.md) · [46](https://github.com/nostr-protocol/nips/blob/master/46.md) · [47](https://github.com/nostr-protocol/nips/blob/master/47.md) ·
[48](https://github.com/nostr-protocol/nips/blob/master/48.md) · [49](https://github.com/nostr-protocol/nips/blob/master/49.md) · [50](https://github.com/nostr-protocol/nips/blob/master/50.md) · [51](https://github.com/nostr-protocol/nips/blob/master/51.md) · [53](https://github.com/nostr-protocol/nips/blob/master/53.md) · [56](https://github.com/nostr-protocol/nips/blob/master/56.md) · [57](https://github.com/nostr-protocol/nips/blob/master/57.md) · [58](https://github.com/nostr-protocol/nips/blob/master/58.md) ·
[59](https://github.com/nostr-protocol/nips/blob/master/59.md) · [60](https://github.com/nostr-protocol/nips/blob/master/60.md) · [62](https://github.com/nostr-protocol/nips/blob/master/62.md) · [65](https://github.com/nostr-protocol/nips/blob/master/65.md) · [66](https://github.com/nostr-protocol/nips/blob/master/66.md) · [67](https://github.com/nostr-protocol/nips/blob/master/67.md) · [70](https://github.com/nostr-protocol/nips/blob/master/70.md) · [73](https://github.com/nostr-protocol/nips/blob/master/73.md) ·
[77](https://github.com/nostr-protocol/nips/blob/master/77.md) · [78](https://github.com/nostr-protocol/nips/blob/master/78.md) · [7D](https://github.com/nostr-protocol/nips/blob/master/7D.md) · [84](https://github.com/nostr-protocol/nips/blob/master/84.md) · [88](https://github.com/nostr-protocol/nips/blob/master/88.md) · [89](https://github.com/nostr-protocol/nips/blob/master/89.md) · [92](https://github.com/nostr-protocol/nips/blob/master/92.md) · [94](https://github.com/nostr-protocol/nips/blob/master/94.md) ·
[98](https://github.com/nostr-protocol/nips/blob/master/98.md) · [A0](https://github.com/nostr-protocol/nips/blob/master/A0.md) · [B0](https://github.com/nostr-protocol/nips/blob/master/B0.md) · [B7](https://github.com/nostr-protocol/nips/blob/master/B7.md) · [C0](https://github.com/nostr-protocol/nips/blob/master/C0.md) · [C7](https://github.com/nostr-protocol/nips/blob/master/C7.md)

Of NIP-89 only the `client` tag is there.

NIP-01 is the root of `nostr`. Most other NIPs have a `nostr.nipNN` namespace, with lowercase letters
(`nostr.nipb7`). Some features live on the types they extend, such as NIP-40 expiration on `nostr.Event`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT, see [LICENSE](LICENSE). bloodstr began as a port of [rust-nostr](https://github.com/nostrdevkit/nostr), whose
copyright lines are kept there; [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists the projects that some packages
derive from.
