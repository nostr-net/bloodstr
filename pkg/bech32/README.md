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
| `decode_bytes(text, checksum: .Bech32)` | the same result, requiring the requested checksum and canonical byte padding |

## Contract

- `decode` accepts all lowercase or all uppercase, never a mix, and lowercases the human-readable part. `uppercase` says which it was.
- `decode` drops trailing bits without a padding check, so two strings can carry the same data. Use `decode_bytes` for byte encodings such as NIP-19.
- Every failure is a `bech32.Error`; no input traps.

## License

MIT, see [LICENSE](../../LICENSE).
