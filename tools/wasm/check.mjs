// Builds `report.blood`, a broad use of package `nostr`, and `sqlite/report.blood`, the SQLite
// event and outbox stores, for wasm32-wasip1 and wasm32-unknown-unknown, runs them and
// checks the fixed lines (`expected.txt` is a native run). Prints the module sizes and, for the
// first, the time of one signature and one verification.
//
//     node tools/wasm/check.mjs        (or bun; needs `blood` on PATH or in $BLOOD, and `wasm-ld`)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { webcrypto } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const expected = readFileSync(new URL("./expected.txt", import.meta.url), "utf8");
const directory = mkdtempSync(join(tmpdir(), "nostr-wasm-"));

function build(entry, target, emit) {
    const file = join(directory, `${entry}-${target}.wasm`);
    execFileSync(process.env.BLOOD ?? "blood", ["build", entry, "--target", target, "--emit", emit, "-o", file], {
        cwd: root,
        stdio: ["ignore", "ignore", "inherit"],
    });
    return readFileSync(file);
}

let memory;
const view = () => new DataView(memory.buffer);
// What `std.sys.Clock.Live` and `std.sys.Random.Live` import.
const env = {
    __wasi_clock_time_get(clock, _precision, result) {
        const ns = clock === 0 ? BigInt(Date.now()) * 1_000_000n : process.hrtime.bigint();
        view().setBigUint64(result >>> 0, ns, true);
        return 0;
    },
    getentropy(pointer, length) {
        webcrypto.getRandomValues(new Uint8Array(memory.buffer, pointer >>> 0, length >>> 0));
        return 0;
    },
};

class Exit { constructor(code) { this.code = code; } }

// The two WASI calls of the module, so that the script also runs where `node:wasi` is missing.
function wasip1(bytes) {
    const chunks = [];
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes), {
        env,
        wasi_snapshot_preview1: {
            fd_write(descriptor, list, count, written) {
                let total = 0;
                for (let i = 0; i < count; i++) {
                    const pointer = view().getUint32(list + 8 * i, true);
                    const length = view().getUint32(list + 8 * i + 4, true);
                    const chunk = Buffer.from(memory.buffer, pointer, length);
                    if (descriptor === 1) chunks.push(Buffer.from(chunk));
                    else writeSync(descriptor, chunk);
                    total += length;
                }
                view().setUint32(written, total, true);
                return 0;
            },
            proc_exit(code) { throw new Exit(code); },
        },
    });
    memory = exports.memory;
    try {
        exports._start();
    } catch (error) {
        if (!(error instanceof Exit) || error.code !== 0) throw error;
    }
    return Buffer.concat(chunks).toString();
}

function unknown(bytes) {
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env });
    memory = exports.memory;
    exports.__wasm_call_ctors?.();
    const size = 16384;
    const out = exports.blood_alloc(size, 16) >>> 0;
    assert.notEqual(out, 0);
    const length = exports.wasm_report(out, size) >>> 0;
    const report = Buffer.from(memory.buffer, out, length).toString();
    exports.blood_free(out, size);
    return report;
}

// Checks the report of `wasm_check.main` and returns the timings.
function core(report, target) {
    assert.equal(report.slice(0, expected.length), expected, `${target}: the fixed lines differ from a native run`);
    const rest = report.slice(expected.length);
    for (const line of ["random keys: signed and verified", "clock: after 2023", "nip44 round trip: ok", "nip04 round trip: ok", "nip49 round trip: ok", "verified: 200"]) {
        assert.ok(rest.includes(`${line}\n`), `${target}: missing "${line}" in:\n${rest}`);
    }
    assert.ok(!rest.includes("error:"), rest);
    const time = (name) => (Number(rest.match(new RegExp(`time ${name} ns: (\\d+)`))[1]) / 1000).toFixed(0);
    return `, sign ${time("sign")} us, verify ${time("verify")} us`;
}

function sqlite(report, target) {
    assert.equal(report, "count: 1\nfound: the note\nafter delete: 0\nrelay: wss://relay.example.com\n", target);
    return "";
}

try {
    for (const [entry, check] of [["wasm_check.main", core], ["wasm_check.sqlite.main", sqlite]]) {
        for (const [target, emit, run] of [["wasm32-wasip1", "exe", wasip1], ["wasm32-unknown-unknown", "cdylib", unknown]]) {
            const bytes = build(entry, target, emit);
            const detail = check(run(bytes), target);
            console.log(`${entry} ${target}: ok, ${bytes.length} bytes${detail}`);
        }
    }
} finally {
    rmSync(directory, { recursive: true, force: true });
}
