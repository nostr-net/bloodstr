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
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { instantiate } from "../../pkg/nostr/browser/glue.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const directory = mkdtempSync(join(tmpdir(), "nostr-sdk-wasm-"));

function build(entry, output, extra = []) {
    execFileSync(process.env.BLOOD ?? "blood", ["build", entry, ...extra, "-o", output], {
        cwd: root,
        stdio: ["ignore", "ignore", "inherit"],
    });
}

/** Starts a peer and resolves to the URL it prints and a function that stops it. */
function serve(binary, ...args) {
    const child = spawn(binary, args, { stdio: ["pipe", "pipe", "inherit"] });
    const exited = new Promise((resolve) => child.once("exit", resolve));
    const stop = async () => {
        child.kill();
        await exited;
    };
    return new Promise((resolve, reject) => {
        createInterface({ input: child.stdout }).once("line", (url) => resolve({ url, stop }));
        exited.then((code) => reject(new Error(`${args.join(" ")}: exited with ${code} before it was ready`)));
    });
}

const freePort = () =>
    new Promise((resolve) => {
        const server = createServer().listen(0, "127.0.0.1", () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });

/** Publishes an event the way another client would. */
function publish(url, event) {
    return new Promise((resolve, reject) => {
        const socket = new WebSocket(url);
        socket.onopen = () => socket.send(JSON.stringify(["EVENT", event]));
        socket.onerror = () => reject(new Error(`cannot reach ${url}`));
        socket.onmessage = ({ data }) => {
            const [type, id, accepted, reason] = JSON.parse(data);
            if (type !== "OK" || id !== event.id) return;
            socket.close();
            if (accepted) resolve();
            else reject(new Error(reason));
        };
    });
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

try {
    const wasm = join(directory, "app.wasm");
    build("tools/wasm/sdk", wasm, ["--target", "wasm32-unknown-unknown", "--emit", "cdylib"]);
    const binary = join(directory, "relay");
    build("wasm_check.relay.main", binary);
    const module = await WebAssembly.compile(readFileSync(wasm));

    const wallet = await serve(binary, "wallet");
    const port = String(await freePort());
    let peer = await serve(binary, "relay", port);
    const relay = {
        url: peer.url,
        restart: async () => {
            await peer.stop();
            peer = await serve(binary, "relay", port);
        },
    };
    try {
        const started = performance.now();
        assert.deepEqual(await run(module, relay, wallet.url), EXPECTED);
        console.log(`nostr.client in wasm: ok, ${((performance.now() - started) / 1000).toFixed(1)} s`);
    } finally {
        await peer.stop();
        await wallet.stop();
    }
} finally {
    rmSync(directory, { recursive: true, force: true });
}
