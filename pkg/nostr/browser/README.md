# nostr.browser

Nostr in a web page, on `wasm32-unknown-unknown`. `Signer` is the `nostr.Signer` of the NIP-07 extension (`window.nostr`), and `Transport` connects `nostr.client` through the page's `WebSocket`. The program is the one a native application writes; only the layers differ.

```blood
@export("app_run")
pub fn app_run() {
    provide { nostr.browser.Defaults } {
        provide { nostr.browser.Signer } {
            let _: Option<()> = try {
                nostr.client.run(relays: ["wss://nos.lol"]) { client =>
                    provide { nostr.client.Live(client) } { publish_note()? }
                }?
            }
        }
    }
}
```

Load the module with `glue.js`: `const { call } = await instantiate(bytes); await call("app_run")`. It waits by suspending its stack, so the runtime needs WebAssembly JavaScript Promise Integration (Chrome and Edge 137, Firefox 153, Safari 27, Bun 1.5). The package of the module needs `common: Link { ld_flags: ["--allow-undefined"] }` and `allow_ffi: true` on this dependency. `tools/wasm` holds two such programs.

## License

MIT, see [LICENSE](../../../LICENSE).
