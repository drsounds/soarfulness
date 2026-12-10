import { describe, expect, test } from "bun:test";
import { onIdle } from "./idle";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("onIdle", () => {
  test("coalesces a burst into one run of the latest task", async () => {
    const runs: number[] = [];
    const idle = onIdle(100);
    for (let i = 0; i < 5; i++) idle.schedule(() => runs.push(i), 20);
    await wait(150);
    expect(runs).toEqual([4]);
  });

  test("keeps saving while changes never stop (no debounce starvation)", async () => {
    const runs: number[] = [];
    const idle = onIdle(50);
    const start = Date.now();
    while (Date.now() - start < 300) {
      idle.schedule(() => runs.push(Date.now()), 40);
      await wait(10);
    }
    expect(runs.length).toBeGreaterThanOrEqual(2);
  });

  test("flush runs the waiting task now; cancel drops it", () => {
    const runs: string[] = [];
    const idle = onIdle();
    idle.schedule(() => runs.push("a"), 1000);
    idle.flush();
    idle.schedule(() => runs.push("b"), 1000);
    idle.cancel();
    idle.flush();
    expect(runs).toEqual(["a"]);
  });
});
