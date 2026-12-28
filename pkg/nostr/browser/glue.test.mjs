// bun test pkg/nostr/browser/glue.test.mjs (needs wat2wasm)
import { test } from "bun:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { instantiate } from "./glue.js";

// A page with one buffer for the imports of Page.
const source = execFileSync("wat2wasm", ["-", "--output=-"], { input: `(module
    (import "env" "nostr_window_call" (func $ask (param i32 i32) (result i32)))
    (import "env" "nostr_window_take" (func $answer (param i32 i32)))
    (import "env" "nostr_ws_open" (func $open (param i32 i32 i32) (result i32)))
    (import "env" "nostr_ws_close" (func $close (param i32)))
    (import "env" "nostr_ws_next" (func $next (param i32) (result i32)))
    (import "env" "nostr_ws_take" (func $take (param i32 i32)))
    (memory (export "memory") 1)
    (func (export "ask") (param i32) (result i32) i32.const 0 local.get 0 call $ask)
    (func (export "answer") (param i32) i32.const 0 local.get 0 call $answer)
    (func (export "open") (result i32) i32.const 0 i32.const 0 i32.const 0 call $open)
    (func (export "close") (param i32) local.get 0 call $close)
    (func (export "next") (result i32) i32.const 0 call $next)
    (func (export "take") (param i32) i32.const 0 local.get 0 call $take))` });

test("an extension needs no Object prototype", async () => {
    const nostr = Object.create(null);
    nostr.getPublicKey = async () => "ab".repeat(32);
    const { call, exports } = await instantiate(source, { window: () => ({ nostr }) });
    const bytes = new Uint8Array(exports.memory.buffer);
    const { written } = new TextEncoder().encodeInto('{"method":"getPublicKey","args":[]}', bytes);
    const size = await call("ask", written);
    await call("answer", size);
    assert.deepEqual(JSON.parse(new TextDecoder().decode(bytes.subarray(0, size))), { result: "ab".repeat(32) });
});

