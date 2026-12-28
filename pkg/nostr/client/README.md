# nostr.client

Connections to Nostr relays. `run` opens a scope that owns every connection, hands its body a `Client`, and closes everything when the body is done. `nostr.client.Live(client)` provides `nostr.Relays`, so application code depends on that service alone and runs under `nostr.Relays.Memory` in tests.

```blood
pub fn main() fails { nostr.Error, nostr.client.Error, nostr.Relays.Error } {
    provide { std.sys.Host, std.tasks.PoolTasks, nostr.client.Defaults } {
        let keys = nostr.Keys.generate()?
        defer keys.wipe()
        nostr.client.run(relays: ["wss://nos.lol"]) { client =>
            provide { nostr.client.Live(client) } { greet(keys)? }
        }?
    }
}

fn greet(keys: nostr.Keys) needs { nostr.Relays, std.sys.Clock, std.sys.Random }
    fails { nostr.Error, nostr.Relays.Error } {
    let note = nostr.Draft { kind: .TextNote, content: "Hello from Blood" }
    let _ = nostr.Relays.publish(note.sign(keys)?)?
}
```

## Plugging in

`Defaults` wires five services; provide one of them again inside to change it.

| Service | Default | Changes |
|---|---|---|
| `nostr.client.Transport` | `Transport.Sockets`: TCP, TLS, SOCKS5 | browsers, tests |
| `nostr.client.Admission` | `Admission.All` | which relays and events are let in; `Admission.Signing` answers NIP-42 challenges with the `nostr.Signer` around it |
| `nostr.Outbox` | `Outbox.None` | with `nostr.Outbox.Memory` or a stored one, requests that name no relay follow NIP-65 and NIP-17 |
| `nostr.client.AuthPrompt` | `AuthPrompt.Ignore` | shows the page a remote signer (NIP-46) asks the user to visit |
| `std.Log` | `std.Log.Null` | records under the target `nostr.client` |

## The handle

`Client` adds, removes, bans, connects and disconnects relays, reports each one's status and statistics, streams status changes, and reconciles a `nostr.Store` with relays (NIP-77, `client.sync`). Everything else (publish, fetch, count, subscribe) is `nostr.Relays`. Behaviour is set by `Config`, passed to `run` as labels: timeouts, reconnection, proxy, limits, outbox use. By default the client drops events that match no filter of their request (`filter_check`). It leaves NIP-50 `search` to the relay.

## Remote signer (NIP-46)

`nostr.client.RemoteSigner` is a `nostr.Signer` whose key lives elsewhere; it needs `nostr.Relays` and `nostr.client.AuthPrompt` (`AuthPrompt.Ignore`, part of `nostr.client.Defaults`). Open it with the `bunker://` URI of a signer, or invite one with a `nostrconnect://` URI through `invite_signer`.

```blood
let uri = nostr.nip46.BunkerUri.parse(text)?
let keys = nostr.Keys.generate() catch { e => { uri.wipe(); fail e } }
provide { nostr.client.RemoteSigner(.from_bunker(move uri), move keys, .{}) } {
    let note = nostr.Signer.sign(.{ kind: .TextNote, content: "Signed by a remote signer" })?
}
```

`serve_signer` and `serve_invitation` are the other side: they answer requests with the ambient `nostr.Signer` while their body runs, each request after the `nostr.client.Approval` service.

## Wallet (NIP-47)

`nostr.client.Wallet` is what a program does with a wallet: balance, invoices, payments, notifications. `Wallet.Live(uri, .{})` asks the wallet of a `nostr+walletconnect://` URI over `nostr.Relays`; a test provides its own layer with the operations it uses, so it needs no wallet.

```blood
provide { nostr.client.Wallet.Live(nostr.nip47.Uri.parse(text)?, .{}) } {
    let paid = nostr.client.Wallet.pay_invoice(.{ invoice: bolt11 })?
}
```

`serve_wallet` answers the requests of one connection with the ambient `Wallet`.

## License

MIT, see [LICENSE](../../../LICENSE).
