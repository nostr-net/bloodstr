# nostr.blossom

A client of [Blossom](https://github.com/hzrd149/blossom) media servers: blobs addressed by their SHA-256 over HTTP, with Nostr events as authorization.

## Example

```blood
test "a blob is uploaded and downloaded again" {
    let server = nostr.Url.parse("https://cdn.example.com")?
    let data = std.bytes.of_str("Hello from Blood")
    let hash = nostr.Sha256Hash.digest(data.view_of())
    // Stands in for the server. A program provides a real `http.Client`, such as `http_tls.Live(.None)`.
    let stored = "{\"url\":\"https://cdn.example.com/$hash.txt\",\"sha256\":\"$hash\",\"size\":16,\"type\":\"text/plain\",\"uploaded\":1}"
    let routes: Vec<http.StubRoute> = [
        http.StubRoute.text(.Put, .Exact { path: "/upload" }, 201, stored),
        http.StubRoute.text(.Get, .Exact { path: "/$hash" }, 200, "Hello from Blood"),
    ]
    provide { std.sys.Host, http.Client.Stub(http.ClientStubConfig { routes: move routes }) } {
        // Without these two, requests carry no authorization and no signer is needed.
        provide { nostr.Signer.Local(nostr.Keys.generate()?), nostr.blossom.Authorizer.Signed } {
            let blob = nostr.blossom.upload(server, data.clone(), content_type: .Some("text/plain"))?
            assert blob.sha256 == hash
            // Downloaded bytes are checked against the hash.
            assert nostr.blossom.download(server, hash)? == data
        }
    }
}
```

## What is in it

- `upload`, `upload_media` and `mirror` (`upload_and_mirror` for a user's server list), with `check_upload` and `check_media` asking first.
- `download`, or `open` to stream a blob; `contains`, `list`, `delete` and `report`.
- Each operation takes the server's URL and labelled `Options`: `content_type`, `payment`, `range`, `limit`, `timeout` and the others.
- `Uri` is a `blossom:` URI: `Uri.parse`, `Uri.download` from whichever server has it. `find_hash` reads the hash out of a dead link; a user's servers are `nostr.nipb7.servers`.
- `Authorizer` decides what is signed. `Authorizer.None`, the default, signs nothing; `Authorizer.Signed` signs with the ambient `nostr.Signer`.
- A server that wants payment fails with `.PaymentRequired`; pay, and pass the proof as `payment`.

`http_tls.Live(.None)` reaches TLS 1.3 and 1.2 servers. The ambient `http.Client` must not follow redirects itself (no `http.Client.Redirects`): blob redirects are checked here. Use an HTTPS server for authorization and payments. They go to the original URL even over plain HTTP, but only redirects within the original HTTPS origin keep them.

Covers BUD-01 to BUD-12 as a client. BUD-13 (`PUT` and `POST /<sha256>`) and a server are not implemented.

`examples/blossom.blood` uploads a file, lists, downloads and deletes it: `blood run examples.blossom.main -- SERVER FILE`.

## License

MIT, see [LICENSE](../../../LICENSE).
