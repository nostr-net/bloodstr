# nostr.signer_proxy

Lends the `window.nostr` of a NIP-07 browser extension to a native program. `run` serves a local page that a browser tab keeps open; `Signer` is the `nostr.Signer` that sends every request through that tab.

```blood
nostr.signer_proxy.run { proxy =>
    std.sys.Stdio.write_out("open ${proxy.url()}\n")?
    provide { nostr.signer_proxy.Signer(proxy) } {
        let note = nostr.Signer.sign(.{ kind: .TextNote, content: "signed in the browser" })?
    }
}?
```

`run` takes the fields of `Config` as labels: `address` (`127.0.0.1:7400`), `timeout` of one request (30 seconds) and `page`, a page of the program's own that loads `/proxy.js`. Anyone who reaches the address and loads the page can use the signer, so keep it on loopback. The server checks the `Host` and `Origin` headers, and the two endpoints need the token of the session.

## License

MIT, see [LICENSE](../../../LICENSE).
