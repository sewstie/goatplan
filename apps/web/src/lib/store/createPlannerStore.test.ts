import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TermFile, TermSummary } from "@/lib/data/types";
import { EngineFailureError } from "@/lib/engine/EngineClient";
import type {
  LoadTermResponse,
  SolveRequest,
  SolveResponse,
} from "@/lib/engine/types";
import { diagnosisText } from "@/lib/diagnosis/diagnosisText";
import { createPlannerStore, SOLVE_DELAY_MS } from "./createPlannerStore";
import { draftKey, emptyDraft, LAST_TERM_KEY, readDraft } from "./draft";
import { selectChosenSections } from "./selectors";
import {
  loaded,
  MemoryStorage,
  solved,
  termFile,
  termSummary,
} from "./testing/fixtures";
import type { PlannerStore } from "./types";
import { lectureProfessorTerm } from "./testing/lectureProfessors";

const NOW = new Date("2026-10-17T12:00:00Z");

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(
  options: { storage?: MemoryStorage; terms?: TermSummary[] } = {},
) {
  const storage = options.storage ?? new MemoryStorage();
  const buffers = new Map<string, ArrayBuffer>();
  const engine = {
    loadTerm: vi.fn<
      (termId: string, buffer?: ArrayBuffer | null) => Promise<LoadTermResponse>
    >(async (termId) => loaded(termId)),
    solve: vi.fn(async (request: SolveRequest): Promise<SolveResponse> =>
      solved(request),
    ),
  };
  const deps = {
    engine,
    loadTermIndex: vi.fn(async () => ({
      terms: options.terms ?? [
        termSummary("2027-C"),
        termSummary("2027-D", "2027-05-05"),
      ],
    })),
    loadTerm: vi.fn(async (termId: string): Promise<TermFile> => {
      buffers.set(termId, new ArrayBuffer(8));
      return termFile(termId);
    }),
    takeTermBuffer: vi.fn((termId: string) => {
      const buffer = buffers.get(termId) ?? null;
      buffers.delete(termId);
      return buffer;
    }),
    storage,
    now: () => NOW,
    track: vi.fn(),
  };
  const store = createPlannerStore(deps);
  return { store, engine, deps, storage, state: () => store.getState() };
}

/** Lets pending promise callbacks run. */
const flush = () => vi.advanceTimersByTimeAsync(0);

/** Like the fixture engine, but each schedule shows one lab with no same-time alternative. */
function separateLabs(request: SolveRequest, count = 2): SolveResponse {
  const response = solved(request);
  if (!response.ok) return response;
  response.schedules = response.schedules.slice(0, count);
  for (const schedule of response.schedules) {
    for (const course of schedule.courses)
      course.alternatives = [[...course.sections]];
  }
  return response;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("init", () => {
  it("picks the first upcoming term and loads it into the engine with the file's bytes", async () => {
    const { state, engine, deps } = setup();
    await state().init();
    expect(state()).toMatchObject({
      termId: "2027-C",
      termStatus: "ready",
      termError: null,
    });
    expect(state().term?.term.id).toBe("2027-C");
    expect(deps.loadTerm).toHaveBeenCalledTimes(1);
    expect(engine.loadTerm).toHaveBeenCalledWith(
      "2027-C",
      expect.any(ArrayBuffer),
    );
  });

  it("prefers the term used last time and hides terms that have ended", async () => {
    const storage = new MemoryStorage();
    storage.setItem(LAST_TERM_KEY, "2027-D");
    const { state } = setup({
      storage,
      terms: [
        termSummary("2026-A", "2026-10-09"),
        termSummary("2027-C"),
        termSummary("2027-D", "2027-05-05"),
      ],
    });
    await state().init();
    expect(state().termId).toBe("2027-D");
    expect(state().terms.map((term) => term.id)).toEqual(["2027-C", "2027-D"]);
  });

  it("runs once, reports a failed index load, and can try again", async () => {
    const { state, deps } = setup();
    deps.loadTermIndex.mockRejectedValueOnce(new Error("offline"));
    await state().init();
    expect(state()).toMatchObject({
      termStatus: "error",
      termError: "offline",
    });

    await Promise.all([state().init(), state().init()]);
    expect(deps.loadTermIndex).toHaveBeenCalledTimes(2);
    expect(state().termStatus).toBe("ready");
  });
});

describe("solving", () => {
  it("waits 200 ms after the last change, then asks the engine", async () => {
    const { state, engine } = setup();
    await state().init();
    state().addCourse("AE 2320");
    expect(state().solveStatus).toBe("waiting");

    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS - 1);
    expect(engine.solve).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.solve).toHaveBeenCalledTimes(1);
    expect(engine.solve.mock.calls[0][0].courses).toEqual(["AE 2320"]);
    expect(state()).toMatchObject({ solveStatus: "done", scheduleIndex: 0 });
    expect(state().response?.ok).toBe(true);
  });

  it("collapses quick changes into one solve", async () => {
    const { state, engine } = setup();
    await state().init();
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(100);
    state().addCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS - 1);
    expect(engine.solve).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.solve).toHaveBeenCalledTimes(1);
    expect(engine.solve.mock.calls[0][0].courses).toEqual([
      "AE 2320",
      "AE 2410",
    ]);
  });

  it("clears the answer without asking the engine when the plan is empty", async () => {
    const { state, engine } = setup();
    await state().init();
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().removeCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(1);
    expect(state()).toMatchObject({ response: null, solveStatus: "idle" });
  });

  it("keeps only the answer to the latest solve", async () => {
    const { state, engine } = setup();
    await state().init();
    const slow = deferred<SolveResponse>();
    engine.solve.mockImplementationOnce(() => slow.promise);

    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().addCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    slow.resolve(solved({ version: 1, courses: ["AE 2320"] }));
    await flush();

    const response = state().response;
    expect(
      response?.ok &&
        response.schedules[0].courses.map((course) => course.code),
    ).toEqual(["AE 2320", "AE 2410"]);
  });

  it("reloads the term and retries once when the engine lost it", async () => {
    const { state, engine } = setup();
    await state().init();
    engine.solve.mockResolvedValueOnce({
      ok: false,
      version: 1,
      error: { code: "noTerm", message: "No term loaded", detail: null },
    });
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.loadTerm).toHaveBeenLastCalledWith("2027-C", null);
    expect(engine.solve).toHaveBeenCalledTimes(2);
    expect(state()).toMatchObject({ solveStatus: "done" });
  });

  it("reports when the engine couldn't answer", async () => {
    const { state, engine } = setup();
    await state().init();
    engine.solve.mockRejectedValueOnce(
      new EngineFailureError("workerCrashed", "The engine worker crashed."),
    );
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state()).toMatchObject({
      solveStatus: "error",
      solveError: "The engine worker crashed.",
    });
  });

  it("keeps engine errors as the response", async () => {
    const { state, engine } = setup();
    await state().init();
    const error: SolveResponse = {
      ok: false,
      version: 1,
      error: { code: "internal", message: "Bug", detail: null },
    };
    engine.solve.mockResolvedValueOnce(error);
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state()).toMatchObject({ response: error, solveStatus: "done" });
  });
});

describe("drafts", () => {
  it("starts a fresh draft at Any time with no blocked time and only open sections", async () => {
    const { state, engine } = setup();
    await state().init();
    expect(state().preferences).toEqual({
      startsAfter: 0,
      blocked: [],
      onlyOpen: true,
    });

    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve.mock.calls.at(-1)?.[0].preferences).toEqual({
      startsAfter: 0,
      blocked: [],
      onlyOpen: true,
      locked: {},
      anyOf: {},
    });
  });

  it("saves the draft per term and restores it on the next visit", async () => {
    const storage = new MemoryStorage();
    const first = setup({ storage });
    await first.state().init();
    first.state().addCourse("AE 2320");
    const preferences = {
      startsAfter: 540,
      blocked: [{ day: "Fri" as const, start: 840, end: 960, label: "Work" }],
      onlyOpen: false,
    };
    first.state().setPreferences(preferences);
    first.state().setProfessor("AE 2320", "Ye Lu");
    first.state().lockSection("AE 2320", "AE 2320-CX02");
    expect(readDraft(storage, "2027-C")).toMatchObject({
      courses: ["AE 2320"],
      preferences,
      professorByCourse: { "AE 2320": "Ye Lu" },
      locks: { "AE 2320": ["AE 2320-CX02"] },
    });

    const second = setup({ storage });
    await second.state().init();
    expect(second.state()).toMatchObject({
      courses: ["AE 2320"],
      preferences,
      professorByCourse: { "AE 2320": "Ye Lu" },
      locks: { "AE 2320": ["AE 2320-CX02"] },
    });
    expect(second.engine.solve).toHaveBeenCalledTimes(1);
    expect(second.engine.solve.mock.calls[0][0].preferences).toEqual({
      ...preferences,
      blocked: [{ day: "Fri", start: 840, end: 960 }],
      locked: { "AE 2320": ["AE 2320-CX02"] },
      anyOf: { "AE 2320": ["AE 2320-CL01"] },
    });
  });

  it("keeps each term's own draft when switching terms", async () => {
    const { state, storage } = setup();
    await state().init();
    state().addCourse("AE 2320");
    state().setPreferences({ startsAfter: 600, onlyOpen: false });

    await state().setTerm("2027-D");
    expect(state().courses).toEqual([]);
    expect(state().preferences).toEqual({
      startsAfter: 0,
      blocked: [],
      onlyOpen: true,
    });
    state().addCourse("AB 1533");

    await state().setTerm("2027-C");
    expect(state().courses).toEqual(["AE 2320"]);
    expect(state().preferences).toEqual({
      startsAfter: 600,
      blocked: [],
      onlyOpen: false,
    });
    await state().setTerm("2027-D");
    expect(state().courses).toEqual(["AB 1533"]);
    expect(state().preferences).toEqual({
      startsAfter: 0,
      blocked: [],
      onlyOpen: true,
    });
    expect(storage.getItem(LAST_TERM_KEY)).toBe("2027-D");
  });

  it("ignores a broken saved draft", async () => {
    const storage = new MemoryStorage();
    storage.setItem(draftKey("2027-C"), "{oops");
    const { state } = setup({ storage });
    await state().init();
    expect(state()).toMatchObject({ termStatus: "ready", courses: [] });
  });

  it("drops saved courses and locks the term no longer has", async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      draftKey("2027-C"),
      JSON.stringify({
        version: 1,
        courses: ["AE 2320", "ZZ 9999"],
        preferences: { startsAfter: 0, blocked: [], onlyOpen: true },
        locks: { "AE 2320": ["AE 2320-ZZ99"] },
        sortPreset: "fewestEarly",
        alternatives: {},
      }),
    );
    const { state } = setup({ storage });
    await state().init();
    expect(state()).toMatchObject({ courses: ["AE 2320"], locks: {} });
  });

  it("ignores changes while the term is still loading", async () => {
    const { state, deps, storage } = setup();
    const slow = deferred<TermFile>();
    deps.loadTerm.mockImplementationOnce(() => slow.promise);
    const loading = state().setTerm("2027-C");
    state().addCourse("AE 2320");
    expect(state().courses).toEqual([]);
    expect(storage.getItem(draftKey("2027-C"))).toBeNull();
    slow.resolve(termFile("2027-C"));
    await loading;
    expect(state().termStatus).toBe("ready");
  });
});

describe("actions", () => {
  async function ready() {
    const context = setup();
    await context.state().init();
    return context;
  }

  it("adds known courses once and removes them with their locks and choices", async () => {
    const { state } = await ready();
    state().addCourse("AE 2320");
    state().addCourse("AE 2320");
    state().addCourse("ZZ 9999");
    state().addCourse("AE 2410");
    expect(state().courses).toEqual(["AE 2320", "AE 2410"]);

    state().lockSection("AE 2320", "AE 2320-CX02");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().chooseAlternative("AE 2320", ["AE 2320-CL01", "AE 2320-CX02"]);
    state().removeCourse("AE 2320");
    expect(state().courses).toEqual(["AE 2410"]);
    expect(state().locks).toEqual({});
    expect(
      Object.values(state().alternatives).every(
        (choice) => !("AE 2320" in choice),
      ),
    ).toBe(true);
  });

  it("locks and unlocks sections of courses in the plan", async () => {
    const { state, engine } = await ready();
    state().lockSection("AE 2320", "AE 2320-CX02");
    expect(state().locks).toEqual({});

    state().addCourse("AE 2320");
    state().lockSection("AE 2320", "AE 2320-CX02");
    state().lockSection("AE 2320", "AE 2320-CL01");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve.mock.calls.at(-1)![0].preferences?.locked).toEqual({
      "AE 2320": ["AE 2320-CX02", "AE 2320-CL01"],
    });

    state().unlockSection("AE 2320", "AE 2320-CX02");
    state().unlockSection("AE 2320", "AE 2320-CL01");
    expect(state().locks).toEqual({});
  });

  it("sends the Best overall weights with the sort preset's primary measure", async () => {
    const { state, engine } = await ready();
    state().addCourse("AE 2320");
    state().setSortPreset("fewestGaps");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve.mock.calls.at(-1)![0].sort).toEqual({
      earlyCutoff: 600,
      perEarlyMinute: 3,
      perGapMinute: 1,
      perDay: 60,
      lateCutoff: 1440,
      perLateMinute: 0,
      primary: "freeMinutes",
    });
  });

  it("keeps a stored draft's sort preset ID and ranks by its measure", async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      draftKey("2027-C"),
      JSON.stringify({
        version: 1,
        ...emptyDraft(),
        courses: ["AE 2320"],
        sortPreset: "fewestDays",
      }),
    );
    const { state, engine } = setup({ storage });
    await state().init();
    await flush();
    expect(state().sortPreset).toBe("fewestDays");
    expect(readDraft(storage, "2027-C")?.sortPreset).toBe("fewestDays");
    expect(engine.solve.mock.calls[0][0].sort?.primary).toBe("days");
  });

  it("remembers the chosen alternative per schedule without solving again", async () => {
    const { state, engine } = await ready();
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);

    state().chooseAlternative("AE 2320", ["AE 2320-CL01", "AE 2320-CX02"]);
    state().chooseAlternative("AE 2320", ["AE 2320-CL01", "AE 2320-ZZ99"]);
    expect(selectChosenSections(state())).toEqual({
      "AE 2320": ["AE 2320-CL01", "AE 2320-CX02"],
    });

    state().nextSchedule();
    expect(selectChosenSections(state())).toEqual({
      "AE 2320": ["AE 2320-CL01", "AE 2320-CX02"],
    });
    state().previousSchedule();
    expect(selectChosenSections(state())).toEqual({
      "AE 2320": ["AE 2320-CL01", "AE 2320-CX02"],
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(1);
  });

  it("pages through schedules within bounds and starts again at the first after a new answer", async () => {
    const { state } = await ready();
    state().nextSchedule();
    expect(state().scheduleIndex).toBe(0);

    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().previousSchedule();
    expect(state().scheduleIndex).toBe(0);
    state().nextSchedule();
    state().nextSchedule();
    expect(state().scheduleIndex).toBe(1);

    state().addCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().scheduleIndex).toBe(0);
  });

  it("applies each kind of diagnosis fix", async () => {
    const { state } = await ready();
    state().addCourse("AE 2320");
    state().addCourse("AB 1533");
    state().lockSection("AE 2320", "AE 2320-CX02");
    state().setPreferences({ blocked: [{ day: "Tue", start: 840, end: 960 }] });

    state().applyFix({
      kind: "relaxStartsAfter",
      startsAfter: 480,
      schedules: 2,
      capped: false,
    });
    expect(state().preferences.startsAfter).toBe(480);
    state().applyFix({ kind: "clearBlocked", schedules: 2, capped: false });
    expect(state().preferences.blocked).toEqual([]);
    state().applyFix({ kind: "allowFull", schedules: 2, capped: false });
    expect(state().preferences.onlyOpen).toBe(false);
    state().applyFix({
      kind: "unlock",
      course: "AE 2320",
      schedules: 2,
      capped: false,
    });
    expect(state().locks).toEqual({});
    state().applyFix({
      kind: "dropCourse",
      course: "AB 1533",
      schedules: 2,
      capped: false,
    });
    expect(state().courses).toEqual(["AE 2320"]);
  });

  it("clears the start restriction, keeps the plan and solves again", async () => {
    const { state, engine, storage } = await ready();
    state().addCourse("AE 2320");
    state().addCourse("AE 2410");
    state().lockSection("AE 2320", "AE 2320-CX02");
    state().setPreferences({
      startsAfter: 600,
      blocked: [{ day: "Tue", start: 840, end: 960, label: "Work" }],
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    const before = readDraft(storage, "2027-C")!;
    const { fixes } = diagnosisText(
      {
        unsure: false,
        emptyCourses: [
          {
            code: "AE 2320",
            optionsInData: 2,
            latestStartsAfter: 540,
            removed: {
              notLocked: 1,
              notAnyOf: 0,
              notOpen: 0,
              startsTooEarly: 1,
              blocked: 0,
            },
          },
        ],
        clashingPairs: [],
        minimalClash: [],
        fixes: [
          {
            kind: "relaxStartsAfter",
            startsAfter: 540,
            schedules: 2,
            capped: false,
          },
        ],
      },
      state(),
    );
    const clear = fixes.find((fix) => fix.label === "Clear start restriction")!;

    state().applyFix(clear.fix);

    expect(state()).toMatchObject({
      courses: before.courses,
      locks: before.locks,
      preferences: { ...before.preferences, startsAfter: 0 },
      solveStatus: "waiting",
    });
    expect(readDraft(storage, "2027-C")).toEqual({
      ...before,
      preferences: { ...before.preferences, startsAfter: 0 },
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenLastCalledWith(
      expect.objectContaining({
        courses: ["AE 2320", "AE 2410"],
        preferences: expect.objectContaining({
          startsAfter: 0,
          locked: { "AE 2320": ["AE 2320-CX02"] },
          blocked: [{ day: "Tue", start: 840, end: 960 }],
        }),
      }),
    );
    expect(state()).toMatchObject({
      solveStatus: "done",
      response: { ok: true, total: 2 },
    });
  });

  it("retains the last displayed choices for diagnosis previews without saving them in the draft", async () => {
    const { state, engine, storage } = await ready();
    engine.solve.mockImplementation(async (request) => separateLabs(request));
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().setScheduleIndex(1);
    const chosen = selectChosenSections(state());
    engine.solve.mockImplementation(async (request) => ({
      ...solved(request),
      total: 0,
      patterns: 0,
      schedules: [],
    }));
    state().setPreferences({ startsAfter: 600 });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().lastChosenSections).toEqual(chosen);
    expect(selectChosenSections(state())).toEqual({});
    expect(JSON.parse(storage.getItem(draftKey("2027-C"))!)).not.toHaveProperty(
      "lastChosenSections",
    );
    await state().setTerm("2027-D");
    expect(state().lastChosenSections).toEqual({});
  });

  it("retries a failed engine request without changing the draft", async () => {
    const { state, engine } = await ready();
    engine.solve.mockRejectedValueOnce(new Error("Worker crashed"));
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().solveStatus).toBe("error");
    await state().retrySolve();
    expect(state().solveStatus).toBe("done");
    expect(engine.solve).toHaveBeenCalledTimes(2);
    expect(engine.solve.mock.calls[0][0]).toEqual(
      engine.solve.mock.calls[1][0],
    );
  });
});

describe("schedules_generated event", () => {
  it("sends once per term, for the first answer with schedules", async () => {
    const { state, engine, deps } = setup();
    await state().init();
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().addCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(deps.track.mock.calls).toEqual([
      ["schedules_generated", { term: "2027-C", found: "2-10" }],
    ]);

    engine.solve.mockImplementation(async (request) => ({
      ...solved(request, "2027-D"),
      total: 101,
    }));
    await state().setTerm("2027-D");
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    await state().setTerm("2027-C");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(deps.track.mock.calls).toEqual([
      ["schedules_generated", { term: "2027-C", found: "2-10" }],
      ["schedules_generated", { term: "2027-D", found: "100+" }],
    ]);
  });

  it("never sends for an empty or failed answer", async () => {
    const { state, engine, deps } = setup();
    await state().init();
    engine.solve
      .mockImplementationOnce(async (request) => ({
        ...solved(request),
        total: 0,
        schedules: [],
      }))
      .mockResolvedValueOnce({
        ok: false,
        version: 1,
        error: { code: "internal", message: "Bug", detail: null },
      })
      .mockRejectedValueOnce(
        new EngineFailureError("workerCrashed", "The engine worker crashed."),
      );
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().addCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().removeCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(3);
    expect(deps.track).not.toHaveBeenCalled();
  });
});

describe("switching terms", () => {
  it("ignores a slower load of an earlier term", async () => {
    const { state, deps } = setup();
    const slow = deferred<TermFile>();
    deps.loadTerm.mockImplementationOnce(() => slow.promise);
    const first = state().setTerm("2027-C");
    await state().setTerm("2027-D");
    slow.resolve(termFile("2027-C"));
    await first;
    expect(state()).toMatchObject({ termId: "2027-D", termStatus: "ready" });
    expect(state().term?.term.id).toBe("2027-D");
  });

  it("reports a term that can't be loaded", async () => {
    const { state, deps } = setup();
    deps.loadTerm.mockRejectedValueOnce(
      new Error("Couldn’t load /data/2027-C.json (HTTP 404)."),
    );
    await state().setTerm("2027-C");
    expect(state()).toMatchObject({
      termStatus: "error",
      termError: "Couldn’t load /data/2027-C.json (HTTP 404).",
    });
    await state().setTerm("not a term");
    expect(state()).toMatchObject({
      termStatus: "error",
      termError: "There is no term not a term.",
    });
  });
});

describe("selected course", () => {
  async function ready(storage = new MemoryStorage()) {
    const context = setup({ storage });
    await context.state().init();
    return context;
  }

  it("is the first planned course once the term loads, and nothing while it loads", async () => {
    const storage = new MemoryStorage();
    storage.setItem(
      draftKey("2027-C"),
      JSON.stringify({
        version: 1,
        courses: ["AE 2410", "AE 2320"],
        preferences: { startsAfter: 0, blocked: [], onlyOpen: true },
        locks: {},
        sortPreset: "fewestEarly",
        alternatives: {},
      }),
    );
    const { state, deps } = setup({ storage });
    const slow = deferred<TermFile>();
    deps.loadTerm.mockImplementationOnce(() => slow.promise);
    const loading = state().init();
    await flush();
    expect(state()).toMatchObject({
      termStatus: "loading",
      selectedCourse: null,
    });
    slow.resolve(termFile("2027-C"));
    await loading;
    expect(state()).toMatchObject({
      selectedCourse: "AE 2410",
      selectedSection: null,
    });

    await state().setTerm("2027-D");
    expect(state().selectedCourse).toBeNull();
  });

  it("follows a new course and isn't saved with the draft", async () => {
    const { state, storage } = await ready();
    state().addCourse("AE 2320");
    state().addCourse("AE 2410");
    expect(state().selectedCourse).toBe("AE 2410");
    expect(storage.getItem(draftKey("2027-C"))).not.toContain("selected");
  });

  it("selects a planned course and one of its sections, and ignores other courses", async () => {
    const { state } = await ready();
    state().addCourse("AE 2320");
    state().addCourse("AE 2410");
    state().selectCourse("AE 2320", "AE 2320-CX02");
    expect(state()).toMatchObject({
      selectedCourse: "AE 2320",
      selectedSection: "AE 2320-CX02",
    });
    state().selectCourse("AB 1533");
    expect(state()).toMatchObject({
      selectedCourse: "AE 2320",
      selectedSection: "AE 2320-CX02",
    });
    state().selectCourse("AE 2410");
    expect(state()).toMatchObject({
      selectedCourse: "AE 2410",
      selectedSection: null,
    });
    state().selectCourse(null);
    expect(state()).toMatchObject({
      selectedCourse: null,
      selectedSection: null,
    });
  });

  it("moves to the next course, else the one before, when the selected course is removed", async () => {
    const { state } = await ready();
    for (const code of ["AE 2320", "AE 2410", "AB 1533"])
      state().addCourse(code);
    state().selectCourse("AE 2410", "AE 2410-C01");
    state().removeCourse("AE 2410");
    expect(state()).toMatchObject({
      selectedCourse: "AB 1533",
      selectedSection: null,
    });
    state().removeCourse("AB 1533");
    expect(state().selectedCourse).toBe("AE 2320");
    state().addCourse("AE 2410");
    state().selectCourse("AE 2320");
    state().removeCourse("AE 2410");
    expect(state().selectedCourse).toBe("AE 2320");
    state().removeCourse("AE 2320");
    expect(state().selectedCourse).toBeNull();
  });
});

describe("professor preferences", () => {
  it.each(["draft", "saved plan"])(
    "restores conflicting professor and section choices from a %s without changing preferences",
    async (source) => {
      const { state, engine, deps, storage } = setup();
      deps.loadTerm.mockResolvedValue(lectureProfessorTerm());
      const draft = {
        ...emptyDraft(),
        courses: ["AE 2320", "AE 2410"],
        professorByCourse: { "AE 2320": "Ye Lu" },
        locks: {
          "AE 2320": ["AE 2320-CL03", "AE 2320-CX03", "AE 2320-CD01"],
          "AE 2410": ["AE 2410-S01"],
        },
        preferences: {
          startsAfter: 540,
          blocked: [
            { day: "Fri" as const, start: 840, end: 960, label: "Work" },
          ],
          onlyOpen: false,
        },
        sortPreset: "fewestGaps" as const,
      };
      engine.solve.mockResolvedValue({
        ok: true,
        version: 1,
        termId: "2027-C",
        total: 0,
        patterns: 0,
        capped: false,
        steps: 1,
        elapsedMs: 1,
        schedules: [],
        diagnosis: {
          unsure: false,
          emptyCourses: [
            {
              code: "AE 2320",
              optionsInData: 8,
              latestStartsAfter: null,
              removed: {
                notLocked: 6,
                notAnyOf: 2,
                notOpen: 0,
                startsTooEarly: 0,
                blocked: 0,
              },
            },
          ],
          clashingPairs: [],
          minimalClash: [],
          fixes: [],
        },
      });
      if (source === "draft") {
        storage.setItem(
          draftKey("2027-C"),
          JSON.stringify({ version: 1, ...draft }),
        );
        await state().init();
      } else {
        await state().init();
        expect(await state().openPlan("2027-C", draft)).toBe(true);
      }
      await flush();
      expect(state()).toMatchObject({ ...draft, solveStatus: "done" });
      expect(selectChosenSections(state())).toEqual({});
      // Later calls only try other professors, one schedule each.
      expect(
        engine.solve.mock.calls
          .filter(([request]) => request.limits?.maxSchedules !== 1)
          .at(-1)![0].preferences,
      ).toMatchObject({
        locked: draft.locks,
        anyOf: {
          "AE 2320": [
            "AE 2320-CL01",
            "AE 2320-CL02",
            "AE 2320-CL05",
            "AE 2320-CL06",
          ],
        },
        startsAfter: 540,
        onlyOpen: false,
        blocked: [{ day: "Fri", start: 840, end: 960 }],
      });
      state().unlockSection("AE 2320", "AE 2320-CL03");
      expect(state()).toMatchObject({
        professorByCourse: draft.professorByCourse,
        preferences: draft.preferences,
        locks: {
          "AE 2320": ["AE 2320-CX03", "AE 2320-CD01"],
          "AE 2410": ["AE 2410-S01"],
        },
      });
    },
  );

  it("hides previous schedules immediately and ignores an older answer during the professor debounce", async () => {
    const { state, engine, deps } = setup();
    deps.loadTerm.mockResolvedValue(lectureProfessorTerm());
    await state().init();
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(selectChosenSections(state())["AE 2320"]).toContain("AE 2320-CL01");
    const pending = deferred<SolveResponse>();
    engine.solve.mockImplementationOnce(() => pending.promise);
    state().setPreferences({ onlyOpen: false });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);

    state().setProfessor("AE 2320", "Mark Richman");
    expect(selectChosenSections(state())).toEqual({});
    pending.resolve(solved({ version: 1, courses: ["AE 2320"] }));
    await flush();
    expect(state().solveStatus).toBe("waiting");
    expect(selectChosenSections(state())).toEqual({});

    engine.solve.mockRejectedValueOnce(new Error("Worker stopped"));
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state()).toMatchObject({
      solveStatus: "error",
      solveError: "Worker stopped",
      response: null,
    });
    expect(selectChosenSections(state())).toEqual({});
  });

  it.each(["draft", "same-term plan", "other-term plan"])(
    "%s keeps an unavailable professor restricted until explicitly cleared",
    async (source) => {
      const { state, engine, storage } = setup();
      const draft = {
        ...emptyDraft(),
        courses: ["AE 2320"],
        professorByCourse: { "AE 2320": "Former Professor" },
        locks: { "AE 2320": ["AE 2320-CX02"] },
        preferences: {
          startsAfter: 540,
          blocked: [
            { day: "Fri" as const, start: 840, end: 960, label: "Work" },
          ],
          onlyOpen: false,
        },
      };
      const termId = source === "other-term plan" ? "2027-D" : "2027-C";
      if (source === "draft") {
        storage.setItem(
          draftKey(termId),
          JSON.stringify({ version: 1, ...draft }),
        );
        await state().init();
      } else {
        await state().init();
        state().addCourse("AE 2410");
        await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
        engine.solve.mockClear();
        expect(
          await state().openPlan(termId, draft, {
            "AE 2320": ["AE 2320-CL01", "AE 2320-CX02"],
          }),
        ).toBe(true);
      }
      await flush();
      expect(state()).toMatchObject({
        ...draft,
        solveStatus: "done",
        solveError: null,
      });
      expect(state().response).toMatchObject({
        ok: true,
        total: 0,
        schedules: [],
        diagnosis: { unsure: false },
      });
      expect(selectChosenSections(state())).toEqual({});
      // First the extra solve that counts "Allow any professor", without the professor rule, then one try per other professor.
      expect(
        engine.solve.mock.calls
          .slice(1)
          .every(
            ([request]) =>
              request.limits?.maxSchedules === 1 &&
              request.preferences?.anyOf?.["AE 2320"]?.length,
          ),
      ).toBe(true);
      expect(engine.solve.mock.calls[0][0].preferences?.anyOf).toEqual({});
      const response = state().response;
      const fix = response?.ok ? response.diagnosis?.fixes[0] : undefined;
      expect(fix).toEqual({
        kind: "clearAnyOf",
        course: "AE 2320",
        schedules: 2,
        capped: false,
      });

      state().applyFix(fix!);
      await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
      expect(state()).toMatchObject({
        locks: draft.locks,
        preferences: draft.preferences,
        professorByCourse: { "AE 2320": null },
      });
      expect(selectChosenSections(state())["AE 2320"]).toContain(
        "AE 2320-CL01",
      );
      expect(engine.solve.mock.calls.at(-1)![0].preferences).toMatchObject({
        locked: draft.locks,
        anyOf: {},
        startsAfter: 540,
        onlyOpen: false,
      });
      expect(readDraft(storage, termId)).toMatchObject({
        locks: draft.locks,
        preferences: draft.preferences,
        professorByCourse: { "AE 2320": null },
      });
    },
  );

  it("ignores instructors assigned only to labs, discussions, or a course without lectures", async () => {
    const { state, deps } = setup();
    deps.loadTerm.mockResolvedValue(lectureProfessorTerm());
    await state().init();
    state().addCourse("AE 2320");
    state().addCourse("AE 2410");
    state().setProfessor("AE 2320", "Lab Tutor");
    state().setProfessor("AE 2320", "Discussion Tutor");
    state().setProfessor("AE 2410", "Seminar Tutor");
    expect(state().professorByCourse).toEqual({});
  });

  it.each(["chooseAlternative", "pickOption"] as const)(
    "%s cannot bypass the lecture professor through an old same-time alternative",
    async (action) => {
      const { state, engine, deps } = setup();
      const term = lectureProfessorTerm();
      const course = term.courses[0];
      course.sections.find((section) => section.code === "CL03")!.meetings =
        course.sections[0].meetings;
      course.sections.find((section) => section.code === "CX03")!.meetings =
        course.sections.find((section) => section.code === "CX01")!.meetings;
      deps.loadTerm.mockResolvedValue(term);
      const current = ["AE 2320-CL01", "AE 2320-CX01", "AE 2320-CD01"];
      const trap = ["AE 2320-CL03", "AE 2320-CX03", "AE 2320-CD01"];
      const otherLab = ["AE 2320-CL01", "AE 2320-CX02", "AE 2320-CD01"];
      engine.solve.mockImplementation(async (request) => {
        const answer = solved(request);
        if (!answer.ok) return answer;
        return {
          ...answer,
          schedules: [
            {
              ...answer.schedules[0],
              courses: [
                {
                  code: "AE 2320",
                  sections: current,
                  alternatives: [current, trap, otherLab],
                  openSeats: 30,
                },
              ],
            },
          ],
        };
      });
      await state().init();
      state().addCourse("AE 2320");
      await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
      state().setProfessor("AE 2320", "Ye Lu");
      await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);

      state()[action]("AE 2320", trap);
      expect(selectChosenSections(state())).toEqual({ "AE 2320": current });
      expect(state().locks).toEqual({});

      state()[action]("AE 2320", otherLab);
      expect(selectChosenSections(state())).toEqual({ "AE 2320": otherLab });
    },
  );

  it.each(["CL01", "CL03"])(
    "selecting and clearing a professor preserves lecture %s, lab, discussion and unrelated locks",
    async (lecture) => {
      const { state, engine, storage, deps } = setup();
      deps.loadTerm.mockResolvedValue(lectureProfessorTerm());
      await state().init();
      state().addCourse("AE 2320");
      state().addCourse("AE 2410");
      state().lockSection("AE 2320", `AE 2320-${lecture}`);
      state().lockSection("AE 2320", "AE 2320-CX01");
      state().lockSection("AE 2320", "AE 2320-CD01");
      state().lockSection("AE 2410", "AE 2410-S01");
      const locks = structuredClone(state().locks);
      const preferences = {
        startsAfter: 540,
        blocked: [{ day: "Fri" as const, start: 840, end: 960, label: "Work" }],
        onlyOpen: false,
      };
      state().setPreferences(preferences);
      await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
      engine.solve.mockClear();
      state().setProfessor("AE 2320", "ye lu");
      expect(state().professorByCourse).toEqual({ "AE 2320": "Ye Lu" });
      expect(state().locks).toEqual(locks);
      expect(state().preferences).toEqual(preferences);
      expect(state().solveStatus).toBe("waiting");
      expect(readDraft(storage, "2027-C")).toMatchObject({
        locks,
        preferences,
        professorByCourse: { "AE 2320": "Ye Lu" },
      });
      await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
      expect(engine.solve).toHaveBeenCalledOnce();
      expect(engine.solve.mock.calls[0][0].preferences).toMatchObject({
        locked: locks,
        anyOf: {
          "AE 2320": [
            "AE 2320-CL01",
            "AE 2320-CL02",
            "AE 2320-CL05",
            "AE 2320-CL06",
          ],
        },
      });
      state().setProfessor("AE 2320", null);
      await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
      expect(state()).toMatchObject({
        locks,
        preferences,
        professorByCourse: { "AE 2320": null },
      });
      expect(engine.solve.mock.calls.at(-1)![0].preferences).toMatchObject({
        locked: locks,
        anyOf: {},
      });
    },
  );

  it("restores each term's choice, clears it through the diagnosis fix and removes it with the course", async () => {
    const { state, engine } = setup();
    await state().init();
    state().addCourse("AE 2320");
    state().setProfessor("AE 2320", "Ye Lu");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    await state().setTerm("2027-D");
    expect(state().professorByCourse).toEqual({});
    await state().setTerm("2027-C");
    expect(state().professorByCourse).toEqual({ "AE 2320": "Ye Lu" });
    state().applyFix({
      kind: "clearAnyOf",
      course: "AE 2320",
      schedules: 2,
      capped: false,
    });
    expect(state().professorByCourse).toEqual({ "AE 2320": null });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve.mock.calls.at(-1)![0].preferences?.anyOf).toEqual({});
    state().removeCourse("AE 2320");
    expect(state().professorByCourse).toEqual({});
  });

  it("ignores unplanned courses, unknown names and repeated selections", async () => {
    const { state, engine } = setup();
    await state().init();
    state().setProfessor("AE 2320", "Ye Lu");
    expect(state().professorByCourse).toEqual({});
    state().addCourse("AE 2320");
    state().setProfessor("AE 2320", "Missing Professor");
    expect(state().professorByCourse).toEqual({});
    state().setProfessor("AE 2320", "Ye Lu");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    engine.solve.mockClear();
    state().setProfessor("AE 2320", "YE LU");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).not.toHaveBeenCalled();
  });
});

describe("openPlan", () => {
  const plan = {
    professorByCourse: { "AE 2320": "Ye Lu" },
    courses: ["AE 2410", "AE 2320"],
    preferences: {
      startsAfter: 600,
      blocked: [{ day: "Fri" as const, start: 840, end: 960, label: "Work" }],
      onlyOpen: false,
    },
    locks: { "AE 2320": ["AE 2320-CX02"] },
    sortPreset: "fewestGaps" as const,
  };
  const chosen = {
    "AE 2410": ["AE 2410-C01"],
    "AE 2320": ["AE 2320-CL01", "AE 2320-CX02"],
  };

  it("switches term, replaces the draft and solves once", async () => {
    const { state, engine, storage } = setup();
    await state().init();
    state().addCourse("AB 1533");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    engine.solve.mockClear();

    const opened = state().openPlan("2027-D", plan, chosen);
    await vi.runAllTimersAsync();
    expect(await opened).toBe(true);
    expect(engine.solve).toHaveBeenCalledTimes(1);
    expect(state()).toMatchObject({
      termId: "2027-D",
      ...plan,
      selectedCourse: "AE 2410",
      solveStatus: "done",
    });
    expect(engine.solve.mock.calls[0][0].preferences).toEqual({
      ...plan.preferences,
      blocked: [{ day: "Fri", start: 840, end: 960 }],
      locked: plan.locks,
      anyOf: { "AE 2320": ["AE 2320-CL01"] },
    });
    expect(readDraft(storage, "2027-D")).toMatchObject(plan);
    expect(readDraft(storage, "2027-C")?.courses).toEqual(["AB 1533"]);
  });

  it("shows the saved sections, picking the same-time alternative", async () => {
    const { state } = setup();
    await state().init();
    const opened = state().openPlan("2027-C", plan, chosen);
    await vi.runAllTimersAsync();
    await opened;
    expect(state().scheduleIndex).toBe(0);
    expect(selectChosenSections(state())).toEqual(chosen);
  });

  it("pages to the schedule with the saved sections", async () => {
    const { state, engine } = setup();
    engine.solve.mockImplementation(async (request) => separateLabs(request));
    await state().init();
    const opened = state().openPlan("2027-C", plan, chosen);
    await vi.runAllTimersAsync();
    await opened;
    expect(state().scheduleIndex).toBe(1);
    expect(selectChosenSections(state())).toEqual(chosen);
  });

  it("solves once without the debounce when the term is already open", async () => {
    const { state, engine } = setup();
    await state().init();
    state().addCourse("AB 1533");
    engine.solve.mockClear();
    const opened = state().openPlan("2027-C", {
      ...plan,
      courses: ["AE 2320", "ZZ 9999"],
    });
    await flush();
    expect(await opened).toBe(true);
    await vi.runAllTimersAsync();
    expect(engine.solve).toHaveBeenCalledTimes(1);
    expect(state()).toMatchObject({
      courses: ["AE 2320"],
      selectedCourse: "AE 2320",
    });
  });

  it("gives up when the term can't load", async () => {
    const { state } = setup();
    const opened = state().openPlan("not a term", plan, chosen);
    await vi.runAllTimersAsync();
    expect(await opened).toBe(false);
    expect(state().termStatus).toBe("error");
  });
});

describe("pickOption", () => {
  async function planned(solve?: (request: SolveRequest) => SolveResponse) {
    const context = setup();
    if (solve)
      context.engine.solve.mockImplementation(async (request) =>
        solve(request),
      );
    await context.state().init();
    context.state().addCourse("AE 2320");
    context.state().addCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    context.engine.solve.mockClear();
    return context;
  }

  it("picks a same-time option in the shown schedule without solving", async () => {
    const { state, engine } = await planned();
    state().nextSchedule();
    state().pickOption("AE 2320", ["AE 2320-CX01", "AE 2320-CL01"]);
    expect(state().scheduleIndex).toBe(1);
    expect(selectChosenSections(state())["AE 2320"]).toEqual([
      "AE 2320-CL01",
      "AE 2320-CX01",
    ]);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).not.toHaveBeenCalled();
  });

  it("pages to a schedule that has the option and the rest of the shown one", async () => {
    const { state, engine } = await planned(separateLabs);
    state().selectCourse("AE 2320", "AE 2320-CX01");
    state().pickOption("AE 2320", ["AE 2320-CL01", "AE 2320-CX02"]);
    expect(state()).toMatchObject({
      scheduleIndex: 1,
      locks: {},
      selectedSection: "AE 2320-CX02",
    });
    expect(selectChosenSections(state())["AE 2320"]).toEqual([
      "AE 2320-CL01",
      "AE 2320-CX02",
    ]);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).not.toHaveBeenCalled();
  });

  it("locks the option's new section when no schedule has it, in place of a lock it drops", async () => {
    const { state, engine } = await planned((request) =>
      separateLabs(request, 1),
    );
    state().lockSection("AE 2320", "AE 2320-CL01");
    state().lockSection("AE 2320", "AE 2320-CX01");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    engine.solve.mockClear();

    state().pickOption("AE 2320", ["AE 2320-CL01", "AE 2320-CX02"]);
    expect(state().locks).toEqual({
      "AE 2320": ["AE 2320-CL01", "AE 2320-CX02"],
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(1);
  });

  it("after locking, shows the schedule that keeps the rest of the shown one", async () => {
    const { state, engine } = await planned((request) =>
      separateLabs(request, 1),
    );
    engine.solve.mockImplementation(async (request) =>
      separateLabs(request, 2),
    );
    state().pickOption("AE 2320", ["AE 2320-CL01", "AE 2320-CX02"]);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().scheduleIndex).toBe(1);
    expect(selectChosenSections(state())["AE 2320"]).toEqual([
      "AE 2320-CL01",
      "AE 2320-CX02",
    ]);

    state().setPreferences({ onlyOpen: false });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().scheduleIndex).toBe(0);
  });

  it("ignores the shown option and options the course doesn't have", async () => {
    const { state } = await planned();
    const before = state();
    state().pickOption("AE 2320", ["AE 2320-CL01", "AE 2320-CX01"]);
    state().pickOption("AE 2320", ["AE 2320-CX01", "AE 2320-CX02"]);
    state().pickOption("AB 1533", ["AB 1533-C01"]);
    expect(state()).toBe(before);
  });
});

describe("setScheduleIndex", () => {
  it("shows a schedule by position, kept within the answer", async () => {
    const { state } = setup();
    await state().init();
    state().setScheduleIndex(1);
    expect(state().scheduleIndex).toBe(0);
    state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().setScheduleIndex(1);
    expect(state().scheduleIndex).toBe(1);
    state().setScheduleIndex(9);
    expect(state().scheduleIndex).toBe(1);
    state().setScheduleIndex(-1);
    expect(state().scheduleIndex).toBe(0);
  });
});

describe("undo remove", () => {
  /** Three planned courses with a lock, a professor and a picked alternative on AE 2320, and a solved answer. */
  async function planned() {
    const context = setup();
    await context.state().init();
    for (const code of ["AE 2410", "AE 2320", "AB 1533"])
      context.state().addCourse(code);
    context.state().lockSection("AE 2320", "AE 2320-CL01");
    context.state().setProfessor("AE 2320", "Ye Lu");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    context
      .state()
      .chooseAlternative("AE 2320", ["AE 2320-CL01", "AE 2320-CX02"]);
    context.state().selectCourse("AE 2320", "AE 2320-CX02");
    context.engine.solve.mockClear();
    return context;
  }

  it("starts without a removed course", async () => {
    const { state } = setup();
    expect(state().removedCourse).toBeNull();
    await state().init();
    expect(state().removedCourse).toBeNull();
  });

  it("keeps a snapshot of the removed course's place, locks, professor, alternatives and selection", async () => {
    const { state } = await planned();
    const key = Object.keys(state().alternatives)[0];
    state().removeCourse("AE 2320");
    expect(state().removedCourse).toEqual({
      code: "AE 2320",
      index: 1,
      locks: ["AE 2320-CL01"],
      professor: "Ye Lu",
      alternatives: { [key]: ["AE 2320-CL01", "AE 2320-CX02"] },
      wasSelected: true,
    });
    expect(state()).toMatchObject({
      courses: ["AE 2410", "AB 1533"],
      locks: {},
      professorByCourse: {},
      selectedCourse: "AB 1533",
    });
  });

  it("puts the course back where it was with everything it had, reselects it and solves once", async () => {
    const { state, engine, storage } = await planned();
    const before = {
      courses: state().courses,
      locks: state().locks,
      professorByCourse: state().professorByCourse,
      alternatives: state().alternatives,
    };
    state().removeCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    engine.solve.mockClear();

    state().undoRemoveCourse();

    expect(state()).toMatchObject({
      ...before,
      removedCourse: null,
      selectedCourse: "AE 2320",
      selectedSection: null,
      solveStatus: "waiting",
    });
    expect(readDraft(storage, "2027-C")).toMatchObject(before);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledOnce();
    expect(engine.solve.mock.calls[0][0]).toMatchObject({
      courses: ["AE 2410", "AE 2320", "AB 1533"],
      preferences: {
        locked: { "AE 2320": ["AE 2320-CL01"] },
        anyOf: { "AE 2320": ["AE 2320-CL01"] },
      },
    });
    expect(selectChosenSections(state())["AE 2320"]).toEqual([
      "AE 2320-CL01",
      "AE 2320-CX02",
    ]);
  });

  it("leaves the selection alone when the removed course wasn't selected, and keeps Any professor", async () => {
    const { state } = await planned();
    state().setProfessor("AE 2410", "Ye Lu");
    state().setProfessor("AE 2410", null);
    state().selectCourse("AB 1533");
    state().removeCourse("AE 2410");
    expect(state().removedCourse).toMatchObject({
      code: "AE 2410",
      index: 0,
      locks: undefined,
      professor: null,
      alternatives: {},
      wasSelected: false,
    });

    state().selectCourse("AE 2320");
    state().undoRemoveCourse();
    expect(state()).toMatchObject({
      courses: ["AE 2410", "AE 2320", "AB 1533"],
      selectedCourse: "AE 2320",
      removedCourse: null,
    });
    expect(state().professorByCourse).toEqual({
      "AE 2320": "Ye Lu",
      "AE 2410": null,
    });
    expect(state().locks).toEqual({ "AE 2320": ["AE 2320-CL01"] });
  });

  it("doesn't add a professor or lock entry the course never had", async () => {
    const { state } = await planned();
    state().removeCourse("AB 1533");
    expect(state().removedCourse).toMatchObject({
      code: "AB 1533",
      index: 2,
      locks: undefined,
      professor: undefined,
    });
    state().undoRemoveCourse();
    expect(state().courses).toEqual(["AE 2410", "AE 2320", "AB 1533"]);
    expect(state().professorByCourse).toEqual({ "AE 2320": "Ye Lu" });
    expect(state().locks).toEqual({ "AE 2320": ["AE 2320-CL01"] });
  });

  it("replaces the snapshot on a second remove, so only the last course comes back", async () => {
    const { state } = await planned();
    state().removeCourse("AE 2410");
    state().removeCourse("AE 2320");
    expect(state().removedCourse).toMatchObject({ code: "AE 2320", index: 0 });
    state().undoRemoveCourse();
    expect(state().courses).toEqual(["AE 2320", "AB 1533"]);
    expect(state().removedCourse).toBeNull();
  });

  it("does nothing on undo or remove without something to act on", async () => {
    const { state } = await planned();
    const before = state();
    state().undoRemoveCourse();
    state().removeCourse("ZZ 9999");
    expect(state()).toBe(before);
  });

  it("dismisses the snapshot without changing the plan", async () => {
    const { state, engine } = await planned();
    state().removeCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    engine.solve.mockClear();
    const { courses, response } = state();
    state().dismissRemovedCourse();
    expect(state()).toMatchObject({ removedCourse: null, courses, response });
    state().undoRemoveCourse();
    expect(state().courses).toEqual(courses);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).not.toHaveBeenCalled();
  });

  it.each<[string, (state: PlannerStore) => unknown]>([
    ["adding a course", (state) => state.addCourse("AE 2320")],
    [
      "changing preferences",
      (state) => state.setPreferences({ onlyOpen: false }),
    ],
    ["changing the sort", (state) => state.setSortPreset("fewestDays")],
    [
      "locking a section",
      (state) => state.lockSection("AE 2410", "AE 2410-C01"),
    ],
    [
      "unlocking a section",
      (state) => state.unlockSection("AB 1533", "AB 1533-C01"),
    ],
    ["choosing a professor", (state) => state.setProfessor("AE 2410", "Ye Lu")],
    [
      "choosing an alternative",
      (state) => state.chooseAlternative("AE 2410", ["AE 2410-C01"]),
    ],
    [
      "picking another option",
      (state) => state.pickOption("AE 2410", ["AE 2410-C01"]),
    ],
    [
      "applying a fix",
      (state) =>
        state.applyFix({
          kind: "relaxStartsAfter",
          startsAfter: 480,
          schedules: 2,
          capped: false,
        }),
    ],
    [
      "applying a remove fix",
      (state) =>
        state.applyFix({
          kind: "dropCourse",
          course: "AB 1533",
          schedules: 2,
          capped: false,
        }),
    ],
    ["switching term", (state) => state.setTerm("2027-D")],
    [
      "opening a plan",
      (state) =>
        state.openPlan("2027-C", { ...emptyDraft(), courses: ["AE 2410"] }),
    ],
  ])("is cleared by %s", async (_, change) => {
    const { state, engine } = setup();
    // AE 2410 shows another same-time section, so choosing or picking C01 still changes the plan.
    engine.solve.mockImplementation(async (request) => {
      const response = solved(request);
      if (!response.ok) return response;
      for (const course of response.schedules.flatMap(
        (schedule) => schedule.courses,
      )) {
        if (course.code === "AE 2410")
          Object.assign(course, {
            sections: ["AE 2410-C02"],
            alternatives: [["AE 2410-C02"], ["AE 2410-C01"]],
          });
      }
      return response;
    });
    await state().init();
    for (const code of ["AE 2320", "AE 2410", "AB 1533"])
      state().addCourse(code);
    state().lockSection("AB 1533", "AB 1533-C01");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);

    state().removeCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().removedCourse).not.toBeNull();
    await change(state());
    expect(state().removedCourse).toBeNull();
  });

  it("stays through selecting a course or section and moving between schedules", async () => {
    const { state } = await planned();
    state().removeCourse("AE 2410");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    const removed = state().removedCourse;
    state().selectCourse("AB 1533");
    state().selectCourse("AE 2320", "AE 2320-CX01");
    state().selectCourse(null);
    state().nextSchedule();
    state().previousSchedule();
    state().setScheduleIndex(1);
    expect(state().removedCourse).toBe(removed);
  });

  it("isn't saved with the draft, so a reload loses it", async () => {
    const { state, storage } = await planned();
    state().removeCourse("AE 2320");
    expect(storage.getItem(draftKey("2027-C"))).not.toContain("removed");
    expect(storage.getItem(draftKey("2027-C"))).not.toContain("wasSelected");
    const reloaded = setup({ storage });
    await reloaded.state().init();
    expect(reloaded.state()).toMatchObject({
      courses: ["AE 2410", "AB 1533"],
      removedCourse: null,
    });
  });
});

describe("blocked time drags", () => {
  const work = { day: "Fri" as const, start: 840, end: 960, label: "Work" };
  const lunch = [
    { day: "Mon" as const, start: 720, end: 780 },
    { day: "Tue" as const, start: 720, end: 780 },
  ];
  const change = {
    days: ["Mon" as const, "Tue" as const],
    start: 720,
    end: 780,
    erased: false,
  };

  async function planned() {
    const context = setup();
    await context.state().init();
    context.state().addCourse("AE 2320");
    context.state().setPreferences({ blocked: [work] });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    context.engine.solve.mockClear();
    return context;
  }

  it("sets the blocked times, keeps the list from before so it can be undone, and solves once", async () => {
    const { state, engine, storage } = await planned();
    state().changeBlocked([work, ...lunch], change);
    expect(state().preferences.blocked).toEqual([work, ...lunch]);
    expect(state().blockedChange).toEqual({ ...change, previous: [work] });
    expect(readDraft(storage, "2027-C")?.preferences.blocked).toEqual([
      work,
      ...lunch,
    ]);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(1);
    expect(engine.solve.mock.calls[0][0].preferences?.blocked).toHaveLength(3);
  });

  it("puts the earlier list back on undo, forgets the change and solves once", async () => {
    const { state, engine } = await planned();
    state().changeBlocked([work, ...lunch], change);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    state().undoBlockedChange();
    expect(state().preferences.blocked).toEqual([work]);
    expect(state().blockedChange).toBeNull();
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(2);
    state().undoBlockedChange();
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledTimes(2);
  });

  it("is forgotten on dismiss or any other change to the plan, and a removed course takes its place", async () => {
    const { state } = await planned();
    state().changeBlocked(lunch, change);
    state().dismissBlockedChange();
    expect(state()).toMatchObject({
      blockedChange: null,
      preferences: expect.objectContaining({ blocked: lunch }),
    });

    state().changeBlocked([work], { ...change, erased: true });
    state().setPreferences({ onlyOpen: false });
    expect(state().blockedChange).toBeNull();

    state().changeBlocked(lunch, change);
    state().removeCourse("AE 2320");
    expect(state().blockedChange).toBeNull();
    expect(state().removedCourse).not.toBeNull();
    state().changeBlocked([work], change);
    expect(state().removedCourse).toBeNull();
  });

  it("isn't saved with the draft", async () => {
    const { state, storage } = await planned();
    state().changeBlocked(lunch, change);
    expect(storage.getItem(draftKey("2027-C"))).not.toContain("previous");
  });
});

describe("drawing mode", () => {
  async function ready() {
    const context = setup();
    await context.state().init();
    context.state().addCourse("AE 2320");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    return context;
  }

  it("starts off and turns on and off", async () => {
    const { state } = await ready();
    expect(state().drawing).toBe(false);
    state().setDrawing(true);
    expect(state().drawing).toBe(true);
    state().setDrawing(false);
    expect(state().drawing).toBe(false);
  });

  it("stays off until the term is ready", () => {
    const { state } = setup();
    state().setDrawing(true);
    expect(state().drawing).toBe(false);
  });

  it("doesn't change the plan, solve or get saved with the draft", async () => {
    const { state, engine, storage } = await ready();
    engine.solve.mockClear();
    const before = storage.getItem(draftKey("2027-C"));
    state().setDrawing(true);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).not.toHaveBeenCalled();
    expect(storage.getItem(draftKey("2027-C"))).toBe(before);
    expect(before).not.toContain("drawing");
  });

  it("stays on through changes to the plan, like a drawn blocked time", async () => {
    const { state } = await ready();
    state().setDrawing(true);
    state().changeBlocked([{ day: "Mon", start: 720, end: 780 }], {
      days: ["Mon"],
      start: 720,
      end: 780,
      erased: false,
    });
    state().undoBlockedChange();
    expect(state().drawing).toBe(true);
  });

  it("turns off when the term changes or a plan opens", async () => {
    const { state } = await ready();
    state().setDrawing(true);
    const switching = state().setTerm("2027-D");
    expect(state().drawing).toBe(false);
    await switching;

    state().setDrawing(true);
    await state().openPlan("2027-D", { ...emptyDraft(), courses: ["AE 2320"] });
    expect(state().drawing).toBe(false);
  });
});

describe("professor fixes", () => {
  it("applies Allow any professor with a start time in one draft change and one solve", async () => {
    const { store, state, engine, storage } = setup();
    await state().init();
    state().addCourse("AE 2320");
    state().addCourse("AE 2410");
    state().setProfessor("AE 2320", "Ye Lu");
    state().setPreferences({ startsAfter: 780 });
    state().selectCourse("AE 2320", "AE 2320-CX01");
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    engine.solve.mockClear();
    const seen: [string | null | undefined, number][] = [];
    const unsubscribe = store.subscribe((next) =>
      seen.push([
        next.professorByCourse["AE 2320"],
        next.preferences.startsAfter,
      ]),
    );

    state().applyFix({
      kind: "clearAnyOf",
      course: "AE 2320",
      startsAfter: 660,
      schedules: 18,
      capped: false,
    });
    unsubscribe();

    expect(
      seen.every(
        ([professor, startsAfter]) => professor === null && startsAfter === 660,
      ),
    ).toBe(true);
    expect(state()).toMatchObject({
      professorByCourse: { "AE 2320": null },
      preferences: { startsAfter: 660 },
      selectedSection: null,
      solveStatus: "waiting",
    });
    expect(readDraft(storage, "2027-C")).toMatchObject({
      professorByCourse: { "AE 2320": null },
      preferences: { startsAfter: 660 },
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledOnce();
    expect(engine.solve.mock.calls[0][0].preferences).toMatchObject({
      startsAfter: 660,
      anyOf: {},
    });
  });

  it("clears the start restriction with startsAfter 0, and keeps the start time without one", async () => {
    const { state, engine } = setup();
    await state().init();
    state().addCourse("AE 2320");
    state().setProfessor("AE 2320", "Ye Lu");
    state().setPreferences({ startsAfter: 780 });
    state().applyFix({
      kind: "clearAnyOf",
      course: "AE 2320",
      startsAfter: 0,
      schedules: 2,
      capped: false,
    });
    expect(state()).toMatchObject({
      professorByCourse: { "AE 2320": null },
      preferences: { startsAfter: 0 },
    });

    state().setProfessor("AE 2320", "Ye Lu");
    state().setPreferences({ startsAfter: 600 });
    state().applyFix({
      kind: "clearAnyOf",
      course: "AE 2320",
      schedules: 2,
      capped: false,
    });
    expect(state()).toMatchObject({
      professorByCourse: { "AE 2320": null },
      preferences: { startsAfter: 600 },
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(engine.solve).toHaveBeenCalledOnce();
  });

  /** A plan with professors no lecture of this term has, so the store answers itself with 0 schedules. */
  async function unavailable(
    professorByCourse: Record<string, string>,
    courses = ["AE 2320", "AE 2410"],
  ) {
    const storage = new MemoryStorage();
    storage.setItem(
      draftKey("2027-C"),
      JSON.stringify({
        version: 1,
        ...emptyDraft(),
        courses,
        professorByCourse,
      }),
    );
    return setup({ storage });
  }

  const fixesOf = (response: SolveResponse | null) =>
    response?.ok ? response.diagnosis?.fixes : undefined;

  it("offers Allow any professor counted by one extra solve without that professor rule", async () => {
    const { state, engine } = await unavailable({
      "AE 2320": "Former Professor",
    });
    await state().init();
    await flush();
    expect(engine.solve.mock.calls[0][0]).toMatchObject({
      courses: ["AE 2320", "AE 2410"],
      preferences: { anyOf: {} },
    });
    expect(state()).toMatchObject({
      solveStatus: "done",
      scheduleIndex: 0,
      response: { ok: true, total: 0, patterns: 0, schedules: [] },
    });
    expect(fixesOf(state().response)).toEqual([
      { kind: "clearAnyOf", course: "AE 2320", schedules: 2, capped: false },
    ]);
    expect(
      diagnosisText(
        (state().response as Extract<SolveResponse, { ok: true }>).diagnosis!,
        state(),
      ).fixes.map((fix) => [fix.label, fix.count]),
    ).toEqual([
      ["Allow any professor for AE 2320", "2 schedules fit"],
      ["Switch AE 2320 to Ye Lu", "2 schedules fit"],
    ]);
    expect(state()).toMatchObject({
      checkingProfessors: false,
      professorFixes: [
        {
          kind: "switchProfessor",
          course: "AE 2320",
          professor: "Ye Lu",
          schedules: 2,
          capped: false,
        },
      ],
    });

    state().applyFix(fixesOf(state().response)![0]);
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state()).toMatchObject({
      professorByCourse: { "AE 2320": null },
      response: { ok: true, total: 2 },
    });
  });

  it("switches to another professor through a professor fix", async () => {
    const { state } = await unavailable({ "AE 2320": "Former Professor" });
    await state().init();
    await flush();
    const [fix] = state().professorFixes;
    expect(fix).toMatchObject({
      kind: "switchProfessor",
      course: "AE 2320",
      professor: "Ye Lu",
    });
    state().applyFix(fix);
    expect(state()).toMatchObject({
      professorByCourse: { "AE 2320": "Ye Lu" },
      professorFixes: [],
      checkingProfessors: false,
    });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state().response).toMatchObject({ ok: true, total: 2 });
  });

  it("keeps other professor rules in the extra solve and gives each unavailable course a fix, in course order", async () => {
    const { state, engine } = await unavailable(
      {
        "AB 1533": "Gone Too",
        "AE 2320": "Ye Lu",
        "AE 2410": "Former Professor",
      },
      ["AE 2410", "AE 2320", "AB 1533"],
    );
    engine.solve.mockImplementation(async (request) => ({
      ...solved(request),
      total: 7,
      capped: true,
    }));
    await state().init();
    await flush();
    expect(engine.solve.mock.calls[0][0].preferences?.anyOf).toEqual({
      "AE 2320": ["AE 2320-CL01"],
    });
    expect(fixesOf(state().response)).toEqual([
      { kind: "clearAnyOf", course: "AE 2410", schedules: 7, capped: true },
      { kind: "clearAnyOf", course: "AB 1533", schedules: 7, capped: true },
    ]);
    expect(state().response).toMatchObject({ total: 0, schedules: [] });
  });

  it("offers no fix when the extra solve finds nothing or fails", async () => {
    const empty = await unavailable({ "AE 2320": "Former Professor" });
    empty.engine.solve.mockImplementation(async (request) => ({
      ...solved(request),
      total: 0,
      patterns: 0,
      schedules: [],
    }));
    await empty.state().init();
    await flush();
    expect(empty.state()).toMatchObject({
      solveStatus: "done",
      response: { ok: true, total: 0 },
    });
    expect(fixesOf(empty.state().response)).toEqual([]);

    const failed = await unavailable({ "AE 2320": "Former Professor" });
    failed.engine.solve.mockRejectedValue(
      new EngineFailureError("workerCrashed", "The engine worker crashed."),
    );
    await failed.state().init();
    await flush();
    expect(failed.state()).toMatchObject({
      solveStatus: "done",
      solveError: null,
      response: { ok: true, total: 0 },
    });
    expect(fixesOf(failed.state().response)).toEqual([]);

    const error = await unavailable({ "AE 2320": "Former Professor" });
    error.engine.solve.mockResolvedValue({
      ok: false,
      version: 1,
      error: { code: "internal", message: "Bug", detail: null },
    });
    await error.state().init();
    await flush();
    expect(error.state()).toMatchObject({
      solveStatus: "done",
      response: { ok: true, total: 0 },
    });
    expect(fixesOf(error.state().response)).toEqual([]);
  });

  it("drops the extra answer when the plan changed while it was solving", async () => {
    const { state, engine } = await unavailable({
      "AE 2320": "Former Professor",
    });
    const slow = deferred<SolveResponse>();
    engine.solve.mockImplementationOnce(() => slow.promise);
    const loading = state().init();
    await flush();
    expect(state().solveStatus).toBe("solving");
    state().setProfessor("AE 2320", null);
    slow.resolve(solved({ version: 1, courses: ["AE 2320", "AE 2410"] }));
    await loading;
    await flush();
    expect(state()).toMatchObject({ solveStatus: "waiting", response: null });
    await vi.advanceTimersByTimeAsync(SOLVE_DELAY_MS);
    expect(state()).toMatchObject({
      solveStatus: "done",
      response: { ok: true, total: 2 },
    });
  });
});
