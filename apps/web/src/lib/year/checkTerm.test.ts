import { describe, expect, it, vi } from "vitest";
import type { SolveRequest } from "@/lib/engine/types";
import { emptyDraft } from "@/lib/store/draft";
import { loaded, solved, termFile } from "@/lib/store/testing/fixtures";
import { checkRequest, createTermChecker, firstFits } from "./checkTerm";

const C = termFile("2027-C");
const D = termFile("2027-D");
const plan = (...courses: string[]) => ({ ...emptyDraft(), courses });

function setup() {
  const calls: string[] = [];
  const engine = {
    loadTerm: vi.fn(async (termId: string) => {
      calls.push(`load ${termId}`);
      return loaded(termId);
    }),
    solve: vi.fn(async (request: SolveRequest) => {
      calls.push(`solve ${request.courses.join()}`);
      return solved(request);
    }),
  };
  return { engine, calls, check: createTermChecker(engine) };
}

describe("checkRequest", () => {
  it("asks only for the counts, and nothing without courses", () => {
    expect(checkRequest(C, plan())).toBeNull();
    expect(checkRequest(C, plan("AE 2320"))?.limits).toEqual({
      maxSchedules: 1,
    });
  });
});

describe("createTermChecker", () => {
  it("solves one term at a time and loads a term only when it changes", async () => {
    const { calls, check } = setup();
    await Promise.all([
      check(C, checkRequest(C, plan("AE 2320"))!),
      check(D, checkRequest(D, plan("AE 2320"))!),
      check(D, checkRequest(D, plan("AE 2410"))!),
    ]);
    expect(calls).toEqual([
      "load 2027-C",
      "solve AE 2320",
      "load 2027-D",
      "solve AE 2320",
      "solve AE 2410",
    ]);
  });

  it("keeps answers, so a term that didn't change isn't solved again", async () => {
    const { engine, check } = setup();
    const first = await check(C, checkRequest(C, plan("AE 2320"))!);
    const again = await check(C, checkRequest(C, plan("AE 2320"))!);
    expect(again).toBe(first);
    expect(engine.solve).toHaveBeenCalledTimes(1);
  });

  it("tries a failed check again and loads its term again", async () => {
    const { engine, check } = setup();
    const request = checkRequest(C, plan("AE 2320"))!;
    engine.solve.mockRejectedValueOnce(new Error("The engine worker crashed."));
    await expect(check(C, request)).rejects.toThrow("crashed");
    await expect(check(C, request)).resolves.toMatchObject({ total: 2 });
    expect(engine.loadTerm).toHaveBeenCalledTimes(2);
  });
});

describe("firstFits", () => {
  it("checks each course with the plan, skips clashes and failed checks, and stops at the limit", async () => {
    const check = vi.fn(async (_term: unknown, request: SolveRequest) => {
      const added = request.courses.at(-1);
      if (added === "AB 1533") throw new Error("The engine worker crashed.");
      return { ...solved(request), total: added === "AE 2410" ? 0 : 2 };
    });
    const codes = ["AE 2410", "AB 1533", "CS 1101", "CS 2102", "MA 1022"];
    await expect(
      firstFits(C, plan("AE 2320"), codes, 2, check),
    ).resolves.toEqual(["CS 1101", "CS 2102"]);
    expect(check.mock.calls.map(([, request]) => request.courses)).toEqual([
      ["AE 2320", "AE 2410"],
      ["AE 2320", "AB 1533"],
      ["AE 2320", "CS 1101"],
      ["AE 2320", "CS 2102"],
    ]);
  });

  it("stops once cancelled", async () => {
    const check = vi.fn(async (_term: unknown, request: SolveRequest) =>
      solved(request),
    );
    await expect(
      firstFits(C, plan(), ["AE 2410"], 3, check, () => true),
    ).resolves.toEqual([]);
    expect(check).not.toHaveBeenCalled();
  });
});
