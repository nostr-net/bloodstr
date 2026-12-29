# nostr

The Nostr protocol: events, keys, filters, relay messages and NIPs.

> [!WARNING]
> **Early, and the cryptography is unaudited. The API will change.**

## Example

```blood
test "getting started" {
    provide { std.sys.Host } {
        // New random keys, or existing ones from hex or `nsec`. Wipe them when done.
        let keys = nostr.Keys.generate()?
        defer nostr.Keys.wipe(move keys)
        assert keys.public_key().to_bech32().starts_with("npub1")

        // A text note: what you write is a `Draft`, what you publish an `Event`.
        let tags = nostr.Tags.new()
        tags.push_row(["t", "blood"])
        let note = nostr.Draft { kind: .TextNote, content: "Hello from Blood", tags: move tags }.sign(keys)?
        note.verify()?

        // A profile.
        let metadata = nostr.Metadata { name: .Some("username"), about: .Some("Description") }
        let profile = metadata.to_draft().sign(keys)?
        assert nostr.Metadata.parse(profile)? == metadata

        // JSON is `std.json`: the message to send to a relay.
        let json = std.json.encode(nostr.ClientMessage.Event(note.clone()))
        assert json.starts_with("[\"EVENT\",")

        // Filters are records; compile one to test many events.
        let filter = nostr.Filter {
            authors: .Some([keys.public_key()]),
            tags: nostr.Filter.tag_queries([(nostr.TagLetter.T, "blood")]),
        }
        assert filter.matcher().matches(note)

        // Whatever holds a key can be the `Signer` service.
        provide { nostr.Signer.Local(keys.duplicate()) } {
            let event = nostr.Signer.sign(nostr.Draft { kind: .TextNote, content: "signed by the service" })?
            assert event.pubkey == keys.public_key()
        }
    }
}
```

More programs are in [`examples/`](../../examples); in a clone, `blood run examples.<name>.main` runs one.

## What is in it

- `nostr.Event`, `nostr.Draft`, `nostr.Keys`, `nostr.Tags`, `nostr.Filter`, `nostr.ClientMessage` and `nostr.RelayMessage`: the protocol of NIP-01. Parsing does not verify: call `Event.verify`, or keep a `nostr.Verifier` when many events come in, which remembers each author's prepared key.
- `nostr.tokenize` splits the text of a note into links, `nostr:` URIs, hashtags and text. `nostr.nip27.mentions` keeps the entities those URIs name.
- Most NIPs have a `nostr.nipNN` namespace, for instance `nostr.nip19.Profile`, `nostr.nip19.Event` and `nostr.nip19.Address`. Some extend the core types directly, such as NIP-50's `nostr.Filter.search`.
- A NIP-50 `search` looks at the content and at a `title`, `description`, `subject` or `name` tag, ignoring case. An empty search matches nothing.
- JSON is `std.json.encode` and `std.json.decode`.

## Capabilities and services

The package declares `.Clock` and `.Random`; the signatures say which function uses what.

- Randomness (`std.sys.Random`) for key generation, signing and encryption; the clock (`std.sys.Clock`) for drafts without `created_at`.
- `nostr.Signer` is the service a signer provides: `nostr.Signer.Local` for keys in memory.

## Without an operating system

The package builds for `wasm32-unknown-unknown`; `tools/wasm` has a program that uses it there.

## License

MIT, see [LICENSE](../../LICENSE).
