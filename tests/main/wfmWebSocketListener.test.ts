import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/logger", () => ({
  withScope: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

type Handler = (...args: unknown[]) => void;

class FakeSocket {
  handlers = new Map<string, Handler[]>();
  readyState = 1; // WebSocket.OPEN
  on(event: string, handler: Handler): this {
    const list = this.handlers.get(event) ?? [];
    list.push(handler);
    this.handlers.set(event, list);
    return this;
  }
  emit(event: string, ...args: unknown[]): void {
    for (const handler of this.handlers.get(event) ?? []) handler(...args);
  }
  terminate(): void {}
  ping(): void {}
}

const sockets: FakeSocket[] = [];

vi.mock("../../services/wfmWebSocketCommon", () => ({
  WFM_WS_TIMEOUT_MS: 15_000,
  createWfmWebSocket: vi.fn(() => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket;
  }),
  // Tests emit already-parsed objects; pass them straight through.
  parseWfmWsMessage: (data: unknown) => data,
  sendWfmWsMessage: vi.fn(),
}));

type Listener = typeof import("../../services/wfmWebSocketListener");

async function freshListener(): Promise<Listener> {
  vi.resetModules();
  sockets.length = 0;
  return import("../../services/wfmWebSocketListener");
}

function failSignIn(socket: FakeSocket): void {
  socket.emit("open");
  socket.emit("message", { route: "cmd/auth/signIn:error", payload: { code: 502 } });
}

async function advanceToNextSocket(): Promise<void> {
  // Backoff caps at 60s; run all pending timers to fire the reconnect.
  await vi.runOnlyPendingTimersAsync();
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("wfmWebSocketListener sign-in errors", () => {
  it("retries a transient sign-in error and keeps delivering events after recovery", async () => {
    const listener = await freshListener();
    const onEvent = vi.fn();
    listener.startListening("token", onEvent);
    expect(sockets).toHaveLength(1);

    failSignIn(sockets[0]);
    await advanceToNextSocket();
    expect(sockets).toHaveLength(2);

    sockets[1].emit("open");
    sockets[1].emit("message", { route: "cmd/auth/signIn:ok", payload: {} });
    sockets[1].emit("message", { route: "event/orders/new", payload: { id: 1 } });
    expect(onEvent).toHaveBeenCalledWith("event/orders/new", { id: 1 });
  });

  it("stops for good and fires the give-up callback after three sign-in rejections", async () => {
    const listener = await freshListener();
    const onAuthGiveUp = vi.fn();
    listener.startListening("token", vi.fn(), onAuthGiveUp);

    failSignIn(sockets[0]);
    await advanceToNextSocket();
    failSignIn(sockets[1]);
    await advanceToNextSocket();
    expect(sockets).toHaveLength(3);
    expect(onAuthGiveUp).not.toHaveBeenCalled();

    failSignIn(sockets[2]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sockets).toHaveLength(3);
    expect(onAuthGiveUp).toHaveBeenCalledTimes(1);
  });

  it("a successful sign-in resets the failure count", async () => {
    const listener = await freshListener();
    listener.startListening("token", vi.fn());

    failSignIn(sockets[0]);
    await advanceToNextSocket();

    sockets[1].emit("open");
    sockets[1].emit("message", { route: "cmd/auth/signIn:ok", payload: {} });

    // Two more failures after the reset: without it this would be the third
    // strike and the listener would stop instead of reconnecting.
    sockets[1].emit("message", { route: "cmd/auth/signIn:error", payload: {} });
    await advanceToNextSocket();
    failSignIn(sockets[2]);
    await advanceToNextSocket();
    expect(sockets).toHaveLength(4);
  });
});

describe("wfmWebSocketListener reconnect backoff", () => {
  function authenticateThenClose(socket: FakeSocket): void {
    socket.emit("open");
    socket.emit("message", { route: "cmd/auth/signIn:ok" });
    socket.emit("close");
  }

  it("backs off a server that authenticates and then drops the socket", async () => {
    const listener = await freshListener();
    listener.startListening("token", vi.fn());

    // Five rounds of authenticate-then-close, never holding long enough to settle.
    for (let round = 0; round < 5; round++) {
      authenticateThenClose(sockets[sockets.length - 1]);
      await advanceToNextSocket();
    }

    expect(sockets).toHaveLength(6);
    // A reset-on-signIn would reconnect at the 1s base delay forever; backing
    // off means the pending delay has grown well past it.
    vi.advanceTimersByTime(1_500);
    expect(sockets).toHaveLength(6);

    listener.stopListening();
  });

  it("resets the backoff once a connection has held", async () => {
    const listener = await freshListener();
    listener.startListening("token", vi.fn());

    authenticateThenClose(sockets[0]);
    await advanceToNextSocket();

    sockets[1].emit("open");
    sockets[1].emit("message", { route: "cmd/auth/signIn:ok" });
    await vi.advanceTimersByTimeAsync(60_000);
    sockets[1].emit("close");
    await advanceToNextSocket();

    expect(sockets).toHaveLength(3);

    listener.stopListening();
  });
});

describe("wfmWebSocketListener token rotation", () => {
  it("reconnects with the rotated token rather than the dead one", async () => {
    const listener = await freshListener();
    const common = await import("../../services/wfmWebSocketCommon");
    const send = vi.mocked(common.sendWfmWsMessage);
    listener.startListening("first", vi.fn());

    listener.updateListenerToken("second");
    sockets[0].emit("open");
    sockets[0].emit("close");
    await advanceToNextSocket();
    send.mockClear();
    sockets[1].emit("open");

    const sent = JSON.stringify(send.mock.calls);
    expect(sent).toContain("second");
    expect(sent).not.toContain("first");

    listener.stopListening();
  });

  it("ignores a rotation once listening has stopped", async () => {
    const listener = await freshListener();
    listener.startListening("first", vi.fn());
    listener.stopListening();

    expect(() => listener.updateListenerToken("second")).not.toThrow();
    expect(sockets).toHaveLength(1);
  });
});

describe("wfmWebSocketListener sendStatusOnListener", () => {
  it("returns null when the listener is not authenticated", async () => {
    const listener = await freshListener();
    await expect(listener.sendStatusOnListener("invisible")).resolves.toBeNull();

    listener.startListening("token", vi.fn());
    sockets[0].emit("open");
    await expect(listener.sendStatusOnListener("invisible")).resolves.toBeNull();
    listener.stopListening();
  });

  it("sends cmd/status/set on the authenticated socket and resolves statusUntil", async () => {
    const listener = await freshListener();
    const common = await import("../../services/wfmWebSocketCommon");
    const send = vi.mocked(common.sendWfmWsMessage);
    listener.startListening("token", vi.fn());
    sockets[0].emit("open");
    sockets[0].emit("message", { route: "cmd/auth/signIn:ok", payload: {} });
    send.mockClear();

    const pending = listener.sendStatusOnListener("invisible", null);
    expect(send).toHaveBeenCalledWith(sockets[0], "@wfm|cmd/status/set", {
      status: "invisible",
      duration: null,
    });
    sockets[0].emit("message", {
      route: "@wfm|cmd/status/set:ok",
      payload: { statusUntil: "2026-12-22T22:00:00Z" },
    });

    await expect(pending).resolves.toEqual({ statusUntil: "2026-12-22T22:00:00Z" });
    listener.stopListening();
  });

  it("rejects on status/set:error or socket close", async () => {
    const listener = await freshListener();
    listener.startListening("token", vi.fn());
    sockets[0].emit("open");
    sockets[0].emit("message", { route: "cmd/auth/signIn:ok", payload: {} });

    const rejected = listener.sendStatusOnListener("invisible", null);
    sockets[0].emit("message", {
      route: "@wfm|cmd/status/set:error",
      payload: { reason: "rate_limited" },
    });
    await expect(rejected).rejects.toThrow("WFM WS error:");

    const dropped = listener.sendStatusOnListener("invisible", null);
    sockets[0].emit("close");
    await expect(dropped).rejects.toThrow("WFM listener socket closed");
    listener.stopListening();
  });
});
