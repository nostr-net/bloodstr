# nostr.relay

> [!WARNING]
> **Blood's cryptography and TLS are early pre-alpha and unaudited. Do not use `wss://` in production.** APIs will change.

A Nostr relay inside a program: `run` serves while its body runs and drops every connection on the way out.

## Example

```blood
/// Takes events of `member` only; everything else is left to the policy it wraps.
priv layer MembersOnly(member: nostr.PublicKey): nostr.relay.Policy needs { nostr.relay.Policy } {
    fn write(event: nostr.Event, context: nostr.relay.Policy.Context) -> nostr.relay.Policy.Write {
        if event.pubkey != member { return .Refuse { prefix: .Restricted, message: "members only" } }
        nostr.relay.Policy.write(event, context)
    }
    ..
}

/// Sends one frame and answers the relay's next one.
priv fn ask(mut conn: wsocket.Conn, message: nostr.ClientMessage) -> nostr.RelayMessage
    needs { std.sys.Net, std.sys.Poll, std.sys.Random } fails { wsocket.Error, std.json.Bad } {
    conn.send(.Text(std.json.encode(message)))?
    answer(mut conn)?
}

priv fn answer(mut conn: wsocket.Conn) -> nostr.RelayMessage
    needs { std.sys.Net, std.sys.Poll, std.sys.Random } fails { wsocket.Error, std.json.Bad } {
    loop {
        match conn.recv(.Some(std.time.seconds(10)))? {
            .Text(text) => return std.json.decode<nostr.RelayMessage>(text)?,
            _ => (),
        }
    }
}

@tag("live")
test "a relay for one member" {
    provide { std.sys.Host, std.tasks.PoolTasks, nostr.relay.Defaults } {
        let keys = nostr.Keys.generate()?
        defer keys.wipe()
        provide { MembersOnly(keys.public_key()) } {
            let limits = nostr.relay.Limits { max_connections: .Some(100) }
            // Port 0, the default, picks a free one.
            nostr.relay.run(address: std.sys.SocketAddr.localhost(0), limits: limits) { relay =>
                let conn = wsocket.connect(std.url.parse(relay.url().as_str())?)?
                defer conn.abort()
                let note = nostr.Draft { kind: .TextNote, content: "Hello from Blood" }.sign(keys)?
                assert ask(mut conn, .Event(note.clone()))? == .Ok { event_id: note.id, accepted: true, message: "" }

                let subscription = nostr.SubscriptionId.new("notes")
                let filter = nostr.Filter { kinds: .Some([.TextNote]) }
                assert ask(mut conn, .Req { subscription_id: subscription.clone(), filters: [filter] })?
                    == .Event { subscription_id: subscription.clone(), event: note.clone() }
                assert answer(mut conn)? is .Eose { .. }

                // The program publishes too, and the subscription receives it.
                let news = nostr.Draft { kind: .TextNote, content: "News" }.sign(keys)?
                assert relay.publish(news.clone())? == .Stored
                assert answer(mut conn)? == .Event { subscription_id: subscription, event: news }
            }?
        }
    }
}
```

## What is in it

- `run(..) { relay => .. }` serves `ws://`; `run_tls(move server, ..)` serves `wss://` with a `tls.TlsServer`.
- The settings are labels of one record, `Config`: `address`, the public `url`, `auth` (NIP-42), `gift_wraps`, `owner`, `blocked_kinds`, `min_difficulty` (NIP-13), `limits`, `rates` (`ratelimit.Config` per connection and kind of message) and `info`.
- The body's `Relay` answers `url`, `address`, `clients` and `is_running`, and does `publish` (store and send), `broadcast` (send only), `serve` (a socket upgraded elsewhere) and `shutdown`.
- Events are kept in the ambient `nostr.Store`. For NIP-62 requests naming this relay, configure the store with the same `relay_url` as the relay's public `url`. `nostr.Store.Memory` alone applies only global requests (`ALL_RELAYS`). Requests to vanish addressed to this relay are verified and sent to the store regardless of posting privileges.
- `Policy` decides what is stored and answered. `Policy.Open` accepts everything; a layer that wraps it overrides `write` or `read`.
- A connection can authenticate up to 64 keys with the same NIP-42 challenge. `Policy.Context.public_key` is the most recent; `context.is_authenticated(key)` checks all of them.
- The NIP-11 document is served over HTTP on the same port.
- NIPs 01, 09, 11, 13, 40, 42, 45, 50, 62, 70 and 77. What is deleted, searched or made to vanish is up to the store.

## Wiring

`std.sys.Net` does not say who is connected, so the relay asks libc's `getpeername`: a program adds `allow_ffi: true` to its `nostr.relay` dependency and provides `nostr.relay.HostPeers` (or `nostr.relay.Peers.Unknown`, when addresses are of no use).

```
provide { std.sys.Host, std.tasks.PoolTasks, std.Log.Null, nostr.relay.HostPeers, nostr.Store.Memory, nostr.relay.Policy.Open } { .. }
```

Tests of clients provide `nostr.relay.Defaults` beside the host and the tasks. A relay that misbehaves needs nothing special: a `read` policy that widens the filter serves events nobody asked for, one that refuses closes subscriptions, and `handshake_delay` makes a relay slow to answer.

## License

MIT, see [LICENSE](../../../LICENSE).
