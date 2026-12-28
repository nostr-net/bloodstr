# bech32

BIP-173 (`bech32`) and BIP-350 (`bech32m`) string encoding in pure Blood (`caps: []`). Nostr's NIP-19 entities are longer than BIP-173 allows, so the limit here is 1023 characters.

## Example

```blood
priv fn example() fails { bech32.Error } {
    let text = bech32.encode("npub", [1, 2, 3])?
    let decoded = bech32.decode(text)?
    assert decoded.hrp == "npub"
    assert decoded.data.len() == 3
    assert decoded.checksum == .Bech32
}
```

| Entry | Does |
|---|---|
| `encode(hrp, data, checksum: .Bech32)` | the lowercase string for 8-bit `data` |
| `decode(text)` | `Decoded { hrp, data, checksum, uppercase }` |

## Contract

- `decode` accepts all lowercase or all uppercase, never a mix, and lowercases the human-readable part. `uppercase` says which it was.
- Trailing bits that do not fill a byte are dropped without a padding check, so two strings can carry the same data. Do not compare encoded strings to compare data.
- Every failure is a `bech32.Error`; no input traps.

## License

MIT, see [LICENSE](../../LICENSE).
