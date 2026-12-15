import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { track } from "./track";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_UMAMI_WEBSITE_ID", "test-site");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  delete window.umami;
});

it("sends an event from before the script loaded once Umami is there", async () => {
  track("plan_saved");
  track("schedules_generated", { term: "2027-C", found: "2-10" });
  await vi.advanceTimersByTimeAsync(1_000);
  window.umami = { track: vi.fn() };
  await vi.advanceTimersByTimeAsync(1_000);
  expect(vi.mocked(window.umami.track).mock.calls).toEqual([
    ["plan_saved", undefined],
    ["schedules_generated", { term: "2027-C", found: "2-10" }],
  ]);
});

it("drops waiting events when the script never loads", async () => {
  track("plan_saved");
  await vi.advanceTimersByTimeAsync(10_000);
  expect(vi.getTimerCount()).toBe(0);
  window.umami = { track: vi.fn() };
  await vi.advanceTimersByTimeAsync(1_000);
  expect(window.umami.track).not.toHaveBeenCalled();
});
