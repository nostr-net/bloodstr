# ciphers

> [!WARNING]
> **`ciphers` is early pre-alpha and unaudited. Do not use it in production.** APIs will change.

The ciphers Nostr needs that `std.crypto` does not have, in pure Blood (`caps: []`): AES-256-CBC with PKCS#7 padding (NIP-04), HChaCha20 and XChaCha20-Poly1305 (NIP-49). Everything else, such as ChaCha20, Poly1305, HMAC, SHA-256 and scrypt, is in `std.crypto`.

## Example

```blood
priv fn example() fails { std.crypto.AeadSealError, std.crypto.AeadOpenError } {
    let key: [u8; 32] = [1; 32]
    let nonce: [u8; 24] = [2; 24]
    let sealed = std.bytes.Bytes.new()
    ciphers.xchacha20_poly1305_seal(key, nonce, b"header", b"secret", mut sealed)?
    let opened = std.bytes.Bytes.new()
    ciphers.xchacha20_poly1305_open(key, nonce, b"header", sealed.view_of(), mut opened)?
    assert opened.view_of() == std.bytes.of_str("secret")
}
```

| Entry | Does |
|---|---|
| `aes256_cbc_encrypt(key, iv, plain, mut out)` | appends the padded ciphertext |
| `aes256_cbc_decrypt(key, iv, sealed, mut out)` | appends the plaintext, or fails with `ciphers.Error` |
| `xchacha20_poly1305_seal(key, nonce, aad, plain, mut out)` | appends ciphertext and tag |
| `xchacha20_poly1305_open(key, nonce, aad, sealed, mut out)` | verifies, then appends the plaintext |
| `hchacha20(key, nonce, mut out)` | the XChaCha subkey |

## Security

- AES-CBC is not authenticated, and whether its padding was valid tells an attacker something. Use it only where a protocol requires it.
- AES is bitsliced: no secret indexes a table or decides a branch. None of this package is checked by the constant-time tools that check `std.crypto`.
- Round keys and subkeys are wiped. Keys and plaintexts belong to the caller, who wipes them.

## License

MIT, see [LICENSE](../../LICENSE).
