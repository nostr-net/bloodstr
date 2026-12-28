# unicode

Unicode 18.0.0 in pure Blood (`caps: []`): the normalization forms NFC, NFD, NFKC and NFKD (UAX #15), and the full lowercase mapping, which `std.text` does not have.

## Example

```blood
priv fn example() fails { std.Malformed } {
    assert unicode.nfc("e\u{301}") == "\u{e9}"
    assert unicode.nfd("\u{e9}") == "e\u{301}"
    assert unicode.nfkc("\u{fb01}") == "fi"
    assert unicode.lowercase("ΟΔΟΣ") == "οδος"

    let password = unicode.nfkc_secret("\u{ff50}ass")?
    defer password.wipe()
    assert password.with_bytes { bytes => bytes == std.bytes.of_str("pass") }
}
```

| Entry | Does |
|---|---|
| `nfc(s)`, `nfd(s)`, `nfkc(s)`, `nfkd(s)` | the normalized text |
| `nfkc_secret(utf8)` | NFKC of a password, as a `std.crypto.Secret`; no stale copy is left behind |
| `lowercase(s)` | lowercase with `İ` and word-final `Σ`; no language-specific rules |

## Tables

`tables.blood` and `case_tables.blood` are generated. To follow a new Unicode version, change `VERSION` in `tools/unicode_tables`, download `UnicodeData.txt`, `CompositionExclusions.txt` and `DerivedCoreProperties.txt` of that version from <https://www.unicode.org/Public/>, and run

```sh
blood run unicode_tables.main -- UCD_DIR pkg/unicode
```

## License

See [LICENSE](../../LICENSE) and [THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md).
