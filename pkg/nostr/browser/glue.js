// Runs a `wasm32-unknown-unknown` program built with package `nostr.browser`: the page's
// `WebSocket` and `window.nostr`, the clock and randomness.
//
// The program is synchronous and waits by suspending its stack with JavaScript Promise Integration
// (`WebAssembly.Suspending`): Chrome/Edge 137, Firefox 153, Safari 27, Bun 1.5. It runs on the main
// thread, where extensions put `window.nostr`; no worker or isolation headers are needed.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const TEXT = 1, BINARY = 2, OPEN = 3, CLOSED = 4, FAILED = 5;

// One request of the `Window` service, see page.blood.
async function ask(getWindow, request) {
    const { method, args } = JSON.parse(request);
    try {
        const nostr = getWindow()?.nostr;
        if (!nostr || (typeof nostr !== "object" && typeof nostr !== "function")) {
            return JSON.stringify({ missing: "window.nostr" });
        }
        if (!method) return "{}";
        const path = method.split(".");
        const name = path.pop();
        const object = path.reduce((holder, key) => holder?.[key], nostr);
        if (typeof object?.[name] !== "function") return JSON.stringify({ missing: method });
        return JSON.stringify({ result: await object[name](...args) });
    } catch (error) {
        return JSON.stringify({ error: String(error?.message ?? error) });
    }
}

/**
 * Instantiates `source` (bytes or a compiled `WebAssembly.Module`) and returns `{ exports, call }`.
 *
 * Call exports with `await call(name, ...args)`: calls are queued, because a second one entering
 * the instance while the first is suspended would corrupt its stack.
 *
 * `connect(url)` builds a socket, `window()` returns the object holding `nostr`, and `imports` adds
 * further imports of the module.
 */
export async function instantiate(source, {
    connect = (url) => new WebSocket(url),
    window: getWindow = () => globalThis.window,
    imports = {},
} = {}) {
    if (typeof WebAssembly.Suspending !== "function") {
        throw new Error("this runtime has no WebAssembly JavaScript Promise Integration (JSPI)");
    }

    let exports;
    let last = 0;
    let wake = null;
    let reply = new Uint8Array();
    const sockets = new Map();
    const events = [];

    const bytes = (pointer, length) => new Uint8Array(exports.memory.buffer, pointer >>> 0, length >>> 0);
    const push = (id, kind, data = new Uint8Array()) => {
        events.push({ id, kind, data });
        wake?.();
    };
    // Socket number, kind, message.
    const size = () => (events.length ? 5 + events[0].data.length : 0);

    function open(pointer, length, timeout) {
        const id = ++last;
        let ws;
        try {
            ws = connect(decoder.decode(bytes(pointer, length).slice()));
        } catch {
            push(id, FAILED);
            return id;
        }
        sockets.set(id, ws);
        let opened = false, ended = false, timer = 0;
        const end = (kind) => {
            clearTimeout(timer);
            if (!ended) push(id, kind);
            ended = true;
        };
        if (timeout > 0) {
            timer = setTimeout(() => {
                end(FAILED);
                ws.close();
            }, timeout);
        }
        ws.binaryType = "arraybuffer";
        ws.onopen = () => {
            clearTimeout(timer);
            opened = true;
            push(id, OPEN);
        };
        ws.onmessage = ({ data }) => {
            if (typeof data === "string") push(id, TEXT, encoder.encode(data));
            else push(id, BINARY, new Uint8Array(data));
        };
        ws.onerror = () => {
            if (!opened) end(FAILED);
        };
        ws.onclose = () => end(opened ? CLOSED : FAILED);
        return id;
    }

    const env = {
        ...imports.env,
        nostr_ws_open: open,
        nostr_ws_send(id, binary, pointer, length) {
            const ws = sockets.get(id);
            if (ws?.readyState !== 1) return;
            const data = bytes(pointer, length).slice();
            ws.send(binary ? data : decoder.decode(data));
        },
        nostr_ws_close(id) {
            sockets.get(id)?.close(1000);
            sockets.delete(id);
        },
        nostr_ws_next: new WebAssembly.Suspending((timeout) => {
            if (events.length || timeout === 0) return size();
            return new Promise((resolve) => {
                const done = () => {
                    clearTimeout(timer);
                    wake = null;
                    resolve(size());
                };
                const timer = setTimeout(done, timeout);
                wake = done;
            });
        }),
        nostr_ws_take(pointer) {
            const { id, kind, data } = events.shift();
            const head = new DataView(exports.memory.buffer, pointer >>> 0, 5);
            head.setUint32(0, id, true);
            head.setUint8(4, kind);
            bytes((pointer >>> 0) + 5, data.length).set(data);
        },
        nostr_window_call: new WebAssembly.Suspending(async (pointer, length) => {
            reply = encoder.encode(await ask(getWindow, decoder.decode(bytes(pointer, length).slice())));
            return reply.length;
        }),
        nostr_window_take: (pointer, length) => bytes(pointer, length).set(reply),
        // What `std.sys.Clock` and `std.sys.Random` import.
        __wasi_clock_time_get(clock, _precision, result) {
            const ns = clock === 0 ? BigInt(Date.now()) * 1_000_000n : BigInt(Math.round(performance.now() * 1e6));
            new DataView(exports.memory.buffer).setBigUint64(result >>> 0, ns, true);
            return 0;
        },
        getentropy(pointer, length) {
            crypto.getRandomValues(bytes(pointer, length));
            return 0;
        },
    };

    const module = source instanceof WebAssembly.Module ? source : await WebAssembly.compile(source);
    ({ exports } = await WebAssembly.instantiate(module, { ...imports, env }));
    exports.__wasm_call_ctors?.();

    let tail = Promise.resolve();
    const call = (name, ...args) => {
        const run = tail.then(() => WebAssembly.promising(exports[name])(...args));
        tail = run.catch(() => {});
        return run;
    };
    return { exports, call };
}
