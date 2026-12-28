// Builds `sdk/app.blood`, a `nostr.client` program for the browser, and runs it under
// `pkg/nostr/browser/glue.js` with the runtime's own `WebSocket` against a relay and a
// wallet, both served by `relay/main.blood`.
//
//     bun tools/wasm/sdk.mjs
//
// Needs JSPI (Bun has it), `blood` on PATH or in $BLOOD, and `wasm-ld`.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { instantiate } from "../../pkg/nostr/browser/glue.js";

const root = fileURLToPath(new URL("../..", import.meta.url));

function build(entry, output, extra = []) {
    execFileSync(process.env.BLOOD ?? "blood", ["build", entry, ...extra, "-o", output], {
        cwd: root,
        stdio: ["ignore", "ignore", "inherit"],
    });
}

/** Starts a peer and resolves to the URL it prints and a function that stops it. */
function serve(binary, ...args) {
    const child = spawn(binary, args, { stdio: ["pipe", "pipe", "inherit"] });
    const exited = new Promise((resolve) => child.once("close", resolve));
    const stop = async () => {
        child.kill();
        await exited;
    };
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            child.kill();
            reject(new Error(`${args[0]} did not start`));
        }, 30_000);
        child.once("error", reject);
        createInterface({ input: child.stdout }).once("line", (url) => {
            clearTimeout(timer);
            resolve({ url, stop });
        });
        exited.then((code) => {
            clearTimeout(timer);
            reject(new Error(`${args[0]}: exited with ${code} before it was ready`));
        });
    });
}

/** Publishes an event the way another client would. */
export async function publish(url, event) {
    const socket = new WebSocket(url);
    let timer;
    try {
        await new Promise((resolve, reject) => {
            timer = setTimeout(() => reject(new Error(`no OK from ${url}`)), 10_000);
            socket.onopen = () => socket.send(JSON.stringify(["EVENT", event]));
            socket.onerror = () => reject(new Error(`cannot reach ${url}`));
            socket.onclose = () => reject(new Error(`${url} closed before OK`));
            socket.onmessage = ({ data }) => {
                try {
                    const [type, id, accepted, reason] = JSON.parse(data);
                    if (type !== "OK" || id !== event.id) return;
                    if (accepted) resolve();
                    else reject(new Error(reason));
                } catch (error) {
                    reject(error);
                }
            };
        });
    } finally {
        clearTimeout(timer);
        socket.close();
    }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function run(module, relay, walletUri) {
    const report = [];
    let exports;
    const text = (pointer, length) => decoder.decode(new Uint8Array(exports.memory.buffer, pointer >>> 0, length >>> 0).slice());
    const env = {
        app_log: (pointer, length) => report.push(text(pointer, length)),
        app_publish: new WebAssembly.Suspending(async (pointer, length) => {
            const event = JSON.parse(text(pointer, length));
            await publish(relay.url, event);
        }),
        app_restart: new WebAssembly.Suspending(async () => {
            await relay.restart();
        }),
    };
    const instance = await instantiate(module, { imports: { env } });
    exports = instance.exports;
    const argument = (value) => {
        const bytes = encoder.encode(value);
        const pointer = exports.blood_alloc(bytes.length, 1) >>> 0;
        new Uint8Array(exports.memory.buffer, pointer, bytes.length).set(bytes);
        return [pointer, bytes.length];
    };
    try {
        await instance.call("app_run", ...argument(relay.url), ...argument(walletUri));
    } catch (error) {
        console.error(report.join("\n"));
        throw error;
    }
    return report;
}

const EXPECTED = [
    "connected: true",
    "subscribed: true",
    "published: 1",
    "notified: true",
    "fetched: 2",
    "synced: 2",
    "lost: true",
    "reconnected: true",
    "published again: 1",
    "still subscribed: true",
    "balance: 100000",
    "done",
];

async function check(directory) {
    const wasm = join(directory, "app.wasm");
    build("tools/wasm/sdk", wasm, ["--target", "wasm32-unknown-unknown", "--emit", "cdylib"]);
    const binary = join(directory, "relay");
    build("wasm_check.relay.main", binary);
    const module = await WebAssembly.compile(readFileSync(wasm));

    const wallet = await serve(binary, "wallet");
    let peer;
    try {
        peer = await serve(binary, "relay", "0");
        const relay = {
            url: peer.url,
            restart: async () => {
                const port = new URL(peer.url).port;
                await peer.stop();
                peer = await serve(binary, "relay", port);
            },
        };
        const started = performance.now();
        assert.deepEqual(await run(module, relay, wallet.url), EXPECTED);
        console.log(`nostr.client in wasm: ok, ${((performance.now() - started) / 1000).toFixed(1)} s`);
    } finally {
        await Promise.all([peer?.stop(), wallet.stop()]);
    }
}

if (import.meta.main) {
    const directory = mkdtempSync(join(tmpdir(), "nostr-sdk-wasm-"));
    try {
        await check(directory);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}
