# tls12

> [!WARNING]
> **Blood's cryptography and TLS are early pre-alpha and unaudited. Do not use them in production.** APIs will change.

A TLS 1.2 client for servers that cannot speak TLS 1.3, over `pkg/tls`: a sans-I/O `Client` and a `Stream` over `std.sys.Net`. Only ECDHE with AEAD suites (AES-GCM and ChaCha20-Poly1305) is offered, and the server certificate is checked against the given `tls.TrustStore`.

## Over a socket

```blood
fn greet(move fd: std.os.Fd, roots: tls.TrustStore)
    needs { std.sys.Net, std.sys.Poll, std.sys.Clock, std.sys.Random } fails { tls12.Error, tls.BadServerName } {
    let name = tls.ServerName.parse("example.com") catch {
        e => {
            std.sys.Net.close_quiet(move fd)
            fail e
        }
    }
    let stream = tls12.connect(move fd, name, roots, alpn: ["http/1.1"])?
    let sent = try stream.write_all("GET / HTTP/1.1\r\nHost: example.com\r\n\r\n", .Some(std.time.seconds(10)))
    stream.close()
    sent?
}
```

`read` never blocks: it answers `Flow.Blocked` when the socket has nothing, and the caller waits on `borrow_fd`. `queue` and `try_flush` write without blocking.

`tls12.is_version_refusal` says whether a failed `pkg/tls` handshake means the server only speaks TLS 1.2.

## Sans-I/O

```blood
fn hello(seed: [u8; 32], now: std.time.Timestamp) fails { tls12.Error, tls.BadServerName } {
    let tx = std.bytes.Bytes.new()
    let client = tls12.Client.new(tls.ServerName.parse("example.com")?, ["http/1.1"], now, seed, mut tx)?
    // Send `tx` to the server and pass what it answers to `client.handshake` until that returns true.
    client.wipe()
}
```

`seed` must be 32 fresh random bytes: every ephemeral value derives from it.

## License

MIT, see [LICENSE](../../LICENSE).
