import { describe, expect, it, vi } from "vitest";

const rest = vi.fn(async () => {});

vi.mock(
  "../../services/win32Process",
  async () => (await import("./win32MemoryFake")).win32ProcessMock,
);
vi.mock("../../services/scanPace", () => ({ createScanPacer: () => ({ rest }) }));

import { readGameAuthzWin } from "../../services/gameMemoryWin";
import { createWin32Fake } from "./win32MemoryFake";

describe("Windows game-memory scan pacing", () => {
  it("lets the pacer rest after every region it reads", async () => {
    const regions = [0n, 256n, 512n].map((base) => ({ base, contents: Buffer.alloc(128) }));
    const { api } = createWin32Fake([{ pid: 42, regions }]);

    await readGameAuthzWin(api);

    expect(rest.mock.calls.length).toBeGreaterThanOrEqual(regions.length);
  });
});
