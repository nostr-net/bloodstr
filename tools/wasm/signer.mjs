// Builds `signer/app.blood`, a program that signs with `window.nostr`, and runs it under
// `pkg/nostr/browser/glue.js` with a stub extension.
//
//     bun tools/wasm/signer.mjs
//
// Needs JSPI (Bun has it, Node 22 does not), `blood` on PATH or in $BLOOD, and `wasm-ld`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { instantiate } from "../../pkg/nostr/browser/glue.js";

const directory = mkdtempSync(join(tmpdir(), "nostr-signer-wasm-"));
const wasm = join(directory, "app.wasm");
let bytes;
try {
    execFileSync(
        process.env.BLOOD ?? "blood",
        ["build", "tools/wasm/signer", "--target", "wasm32-unknown-unknown", "--emit", "cdylib", "-o", wasm],
        { cwd: fileURLToPath(new URL("../..", import.meta.url)), stdio: ["ignore", "ignore", "inherit"] },
    );
    bytes = readFileSync(wasm);
} finally {
    rmSync(directory, { recursive: true, force: true });
}

// A test key, its signature of the note the program asks for, and a peer.
const PUBLIC_KEY = "385c3a6ec0b9d57a4330dbd6284989be5bd00e41c535f9ca39b6ae7c521b81cd";
const SIGNATURE = "1ff0ba9483ccb79578ab76445dd2de1f3a1545dd464481292157a251810a11e7c6c3228f96e2a37fe03961e108f0e7f5a3f49bd4b0c8d496e89c07bb29f64877";
const PEER = "68d81165918100b7da43fc28f7d1fc12554466e1115886b9e7bb326f65ec4272";

// A promise that settles later, as an extension asking the user does.
const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 5));

const signed = (event) => {
    const serialized = JSON.stringify([0, PUBLIC_KEY, event.created_at, event.kind, event.tags, event.content]);
    const id = createHash("sha256").update(serialized).digest("hex");
    return { ...event, id, pubkey: PUBLIC_KEY, sig: SIGNATURE };
};

const calls = [];
const cipher = (scheme) => ({
    encrypt(publicKey, content) {
        calls.push([scheme, "encrypt", publicKey, content, this.scheme]);
        return later(`${scheme} sealed ${content}`);
    },
    decrypt: (publicKey, content) => later(`${scheme} opened ${content}`),
    scheme,
});
const nostr = () => ({
    getPublicKey: () => later(PUBLIC_KEY),
    signEvent(event) {
        calls.push(["signEvent", event]);
        return later(signed(event));
    },
    nip04: cipher("nip04"),
    nip44: cipher("nip44"),
});

let page;
const { call, exports } = await instantiate(bytes, { window: () => page });

async function run(op) {
    const size = 4096;
    const out = exports.blood_alloc(size, 16) >>> 0;
    assert.notEqual(out, 0);
    const length = (await call("app_run", op, out, size)) >>> 0;
    const report = new TextDecoder().decode(new Uint8Array(exports.memory.buffer, out, length));
    exports.blood_free(out, size);
    return report;
}

let cases = 0;
async function expect(op, stub, report) {
    page = stub;
    assert.equal(await run(op), report);
    cases += 1;
}

await expect(0, { nostr: nostr() }, `ok:${PUBLIC_KEY}`);

page = { nostr: nostr() };
const report = await run(1);
assert.ok(report.startsWith("ok:{"), report);
const event = JSON.parse(report.slice(3));
assert.equal(event.sig, SIGNATURE);
assert.equal(event.pubkey, PUBLIC_KEY);
assert.equal(event.content, "Testing browser signer");
const passed = calls.find(([name]) => name === "signEvent")[1];
// NIP-07: the extension gets what the author writes, and adds the rest.
assert.deepEqual(Object.keys(passed).sort(), ["content", "created_at", "kind", "tags"]);
cases += 1;

await expect(2, { nostr: nostr() }, "ok:nip04 sealed Testing browser signer");
assert.deepEqual(calls.at(-1), ["nip04", "encrypt", PEER, "Testing browser signer", "nip04"]);
await expect(3, { nostr: nostr() }, "ok:nip04 opened Testing browser signer");
await expect(4, { nostr: nostr() }, "ok:nip44 sealed Testing browser signer");
await expect(5, { nostr: nostr() }, "ok:nip44 opened Testing browser signer");

// Concurrent calls are queued.
page = { nostr: nostr() };
assert.deepEqual(await Promise.all([run(0), run(2), run(5)]), [
    `ok:${PUBLIC_KEY}`,
    "ok:nip04 sealed Testing browser signer",
    "ok:nip44 opened Testing browser signer",
]);
cases += 1;

// The error cases.
await expect(0, undefined, "error:no window.nostr");
await expect(0, {}, "error:no window.nostr");
await expect(0, { nostr: 1 }, "error:no window.nostr");
await expect(0, { nostr: {} }, "error:unavailable: the page has no window.nostr function getPublicKey");
await expect(2, { nostr: {} }, "error:unsupported");
await expect(4, { nostr: { nip44: {} } }, "error:unsupported");
await expect(0, { nostr: { getPublicKey: () => Promise.reject(new Error("User rejected")) } }, "error:rejected: User rejected");
await expect(0, { nostr: { getPublicKey: () => { throw "not granted"; } } }, "error:rejected: not granted");
await expect(0, { nostr: { getPublicKey: () => 42 } }, "error:bad response");
await expect(1, { nostr: { ...nostr(), signEvent: () => "signed" } }, "error:bad response");
await expect(1, { nostr: { ...nostr(), signEvent: () => ({}) } }, "error:bad response");
await expect(1, { nostr: { ...nostr(), signEvent: () => ({ get sig() { throw new Error("no"); } }) } }, "error:rejected: no");
await expect(1, { nostr: { ...nostr(), signEvent: (e) => ({ ...signed(e), sig: "0".repeat(128) }) } }, "error:bad response");
// The user switched to another account in the extension.
await expect(1, { nostr: { ...nostr(), getPublicKey: () => PEER } }, "error:bad response");

console.log(`window.nostr in wasm: ${cases} cases passed`);
