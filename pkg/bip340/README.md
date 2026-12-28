# bip340

BIP-340 Schnorr signatures over secp256k1, x-only public keys and x-only ECDH, in pure Blood. Signing takes the auxiliary randomness as an argument, so the package needs no capabilities. A `Keypair` holds its own copy of the secret. Wipe each keypair with `wipe`; `from_bytes` leaves the caller's input untouched. It is unaudited.

## Example

```blood
priv fn example() fails { bip340.Error } {
    let bytes: [u8; 32] = [7; 32]
    let pair = bip340.Keypair.from_bytes(bytes)?
    let aux: [u8; 32] = [0; 32]
    let signature = pair.sign(b"message", aux)
    assert bip340.verify(pair.public_key(), b"message", signature)
    pair.wipe()
}
```

In real use both the secret and `aux` come from the operating system's random source.

To check many signatures of one key, prepare it once with `bip340.VerifyKey.parse` and call its `verify`.

## License

See [LICENSE](../../LICENSE) and [THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md).
