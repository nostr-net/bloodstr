# nostr.browser

Nostr in a web page, on `wasm32-unknown-unknown`. `Signer` is the `nostr.Signer` of the NIP-07 extension (`window.nostr`), and `Transport` connects `nostr.client` through the page's `WebSocket`. The program is the one a native application writes; only the layers differ.

```blood
@export("app_run")
pub fn app_run() -> u32 {
    provide { nostr.browser.Defaults } {
        provide { nostr.browser.Signer } {
            let sent: Option<()> = try {
                nostr.client.run(relays: ["wss://nos.lol"]) { client =>
                    provide { nostr.client.Live(client) } {
                        let note = nostr.Signer.sign(.{ kind: .TextNote, content: "Hello from Blood" })?
                        let _ = nostr.Relays.publish(note)?
                    }
                }?
            }
            if sent.is_some() { 0 } else { 1 }
        }
    }
}
```

Load the module with `glue.js`: `const { call } = await instantiate(bytes); const status = await call("app_run")`. A status of `0` means a relay accepted the note. It waits by suspending its stack, so the runtime needs WebAssembly JavaScript Promise Integration (Chrome and Edge 137, Firefox 153, Safari 27, Bun 1.5). The package of the module needs `common: Link { ld_flags: ["--allow-undefined"] }` and `allow_ffi: true` on this dependency. `tools/wasm` holds two such programs.

## License

MIT, see [LICENSE](../../../LICENSE).
