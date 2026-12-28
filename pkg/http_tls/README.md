# http_tls

> [!WARNING]
> **The Blood TLS and cryptography used here are early pre-alpha and unaudited. Do not use them in production.** APIs will change.

`http_tls.Live` is an `http.Client` layer over HTTP/1.1 that reaches both TLS 1.3 and TLS 1.2-only servers: TLS 1.3 from `pkg/tls`, and a second connection with `pkg/tls12` when the server cannot speak it. Blood's `http` clients are TLS 1.3 only.

## Example

```blood
fn fetch(url: str) -> u16
    needs { std.sys.Net, std.sys.Poll, std.sys.Clock, std.sys.Random, std.sys.TlsRoots, http.HostLookup } fails { http.ClientError } {
    provide { http_tls.Live(.None) } {
        http.Client.get(url)?.status
    }
}
```

`Live(.None)` checks certificates against the system's trust anchors, loaded at the first `https://` request; `Live(.Some(store))` checks against `store` alone. `http.LiteralLookup` resolves only IP literals: provide `http.DnsLookup` for host names.

Connections are kept per origin for 90 s for GET, HEAD, OPTIONS and TRACE, which are sent once more if the server has dropped the connection; other methods, and requests with `Connection: close`, take a new one and are sent once. Cleartext `http://` and private addresses are allowed, and redirects are followed only with `http.Client.Redirects` stacked on the layer. Cancelling the task ends a pending request with `RequestError.Cancelled`.

## License

MIT, see [LICENSE](../../LICENSE).
