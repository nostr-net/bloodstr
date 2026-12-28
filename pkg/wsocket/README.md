# wsocket

> [!WARNING]
> **Blood's cryptography and TLS are early pre-alpha and unaudited. Do not use `wss://` in production.** APIs will change. The upgrade handshake uses `std.crypto` even without TLS.

WebSocket (RFC 6455) client and server connections in Blood over `std`, `pkg/tls`, `pkg/tls/io` and `pkg/tls12`. One task owns a connection and sends, receives and waits on it.

## Why not `http.WsClient`

Blood's `pkg/http` has a WebSocket client. This package is separate because it needs what that one does not have:

- the server side: `accept`, `accept_tls`, `Conn.from_upgraded` and `upgrade_response`;
- SOCKS5, including `.onion` names;
- TLS 1.2 for servers that refuse TLS 1.3;
- `Conn.wait`, which wakes for the caller's channels and timers as well as for the socket, and `Conn.queue`, `flush` and `poll`, which never block;
- `Conn.piped` for a host that does the framing itself, such as a browser.

The frame codec is its own too: `http.ws_decode_frame` reports every violation as `Malformed`, including a disallowed close code, which this package answers with status 1002. Depending on `pkg/http` would also give every user of `wsocket` its process and scheduler capabilities.

## Client and server

```blood
/// Takes one connection and sends its first message back.
fn serve(ports: std.sync.Channel<u16>)
    needs { std.sys.Net, std.sys.Poll, std.sys.Random } fails { wsocket.Error } {
    let listener = wsocket.listen(std.sys.SocketAddr.localhost(0))?
    defer listener.close()
    let _ = ports.try_send(listener.local_addr().port())
    let conn = wsocket.accept(listener.accept()?)?
    let echoed = try {
        if conn.recv()? is .Text(text) { conn.send(.Text(text.clone()))? }
    }
    conn.close()
    echoed?
}

fn talk(port: u16)
    needs { std.sys.Net, std.sys.Poll, std.sys.Dns, std.sys.TlsRoots, std.sys.Clock, std.sys.Random, std.test.Asserts }
    fails { wsocket.Error, std.Malformed } {
    let url = std.url.parse("ws://127.0.0.1:$port/")?
    let conn = wsocket.connect(url)?
    let answered = try {
        conn.send(.Text("hello"))?
        assert conn.recv()? is .Text(_)
    }
    conn.close()
    answered?
}
```

A `Conn` must be ended with `close` or `abort`. Settings are labels: `connect(url, proxy: .Some(addr), handshake_timeout: .Some(std.time.seconds(10)))`. The defaults are a 60 s handshake timeout, 64 MiB per message and 16 MiB per frame, and no extra headers or proxy.

A `wss://` `connect` loads the system trust anchors on each call. A program that connects more than once loads them once with `wsocket.Roots.system` and calls `connect_with_roots`; the `Roots` also remember which servers need TLS 1.2.

`recv`, `send` and `Listener.accept` take an optional timeout. `Conn.wait` takes a deadline on `std.sync.wait_clock_ns`, as `std.sync.wait_any` does.

## Tests

The tests run on `std.sim`'s virtual network. Those tagged `live` use loopback sockets and the system's certificates: `blood test --skip-tag live pkg/wsocket` leaves them out.

## License

MIT, see [LICENSE](../../LICENSE).
