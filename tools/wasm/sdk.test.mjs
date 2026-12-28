import { expect, test } from "bun:test";
import { publish } from "./sdk.mjs";

test("publication fails when the relay closes without an OK", async () => {
    const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch(request, server) { server.upgrade(request); },
        websocket: { message(socket) { socket.close(1000); } },
    });
    try {
        await expect(publish(`ws://127.0.0.1:${server.port}`, { id: "note" })).rejects.toThrow("closed before OK");
    } finally {
        server.stop(true);
    }
});
