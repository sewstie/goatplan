import { describe, expect, it } from "vitest";
import type { TermFile } from "@/lib/data/types";
import { createPlannerStore } from "@/lib/store/createPlannerStore";
import { emptyDraft, readDraft, writeDraft } from "@/lib/store/draft";
import {
  loaded,
  MemoryStorage,
  solved,
  termFile,
} from "@/lib/store/testing/fixtures";
import { addToTerm, moveCourse } from "./moveCourse";

const C = termFile("2027-C");
const D = termFile("2027-D");

function setup(courses: { C?: string[]; D?: string[] }) {
  const storage = new MemoryStorage();
  if (courses.C)
    writeDraft(storage, "2027-C", { ...emptyDraft(), courses: courses.C });
  if (courses.D)
    writeDraft(storage, "2027-D", { ...emptyDraft(), courses: courses.D });
  const store = createPlannerStore({
    engine: {
      loadTerm: async (termId) => loaded(termId),
      solve: async (request) => solved(request),
    },
    loadTermIndex: async () => ({ terms: [] }),
    loadTerm: async (termId) => termFile(termId),
    takeTermBuffer: () => null,
    storage,
    solveDelayMs: 0,
  });
  const stored = (termId: string) => readDraft(storage, termId);
  return { store, storage, stored, opened: store.getState().setTerm("2027-C") };
}

describe("moveCourse", () => {
  it("moves a course from the open term to another without an undo", async () => {
    const { store, storage, stored, opened } = setup({
      C: ["AE 2320", "AE 2410"],
    });
    await opened;
    moveCourse(store, storage, "AE 2410", C, D);
    expect(store.getState().courses).toEqual(["AE 2320"]);
    expect(store.getState().removedCourse).toBeNull();
    expect(stored("2027-C")?.courses).toEqual(["AE 2320"]);
    expect(stored("2027-D")).toEqual({ ...emptyDraft(), courses: ["AE 2410"] });
  });

  it("moves a course into the open term and leaves its locks and professor behind", async () => {
    const { store, storage, stored, opened } = setup({ C: [] });
    writeDraft(storage, "2027-D", {
      ...emptyDraft(),
      courses: ["AB 1533", "AE 2320"],
      locks: { "AE 2320": ["AE 2320-CX01"] },
      professorByCourse: { "AE 2320": "Ye Lu" },
    });
    await opened;
    moveCourse(store, storage, "AE 2320", D, C);
    expect(store.getState().courses).toEqual(["AE 2320"]);
    expect(store.getState().locks).toEqual({});
    expect(stored("2027-D")).toMatchObject({
      courses: ["AB 1533"],
      locks: {},
      professorByCourse: {},
    });
  });

  it("leaves both terms alone when the other term doesn't list the course", async () => {
    const { store, storage, stored, opened } = setup({ C: ["AE 2410"], D: [] });
    await opened;
    const noAe2410: TermFile = {
      ...D,
      courses: D.courses.filter((course) => course.code !== "AE 2410"),
    };
    moveCourse(store, storage, "AE 2410", C, noAe2410);
    expect(store.getState().courses).toEqual(["AE 2410"]);
    expect(stored("2027-D")?.courses).toEqual([]);
  });

  it("waits for the open term, so a course is never in both terms or lost", async () => {
    const { store, storage, stored, opened } = setup({ C: [], D: ["AE 2320"] });
    moveCourse(store, storage, "AE 2320", D, C);
    await opened;
    expect(store.getState().courses).toEqual([]);
    expect(stored("2027-D")?.courses).toEqual(["AE 2320"]);
  });

  it("moves a course between two terms that aren't open", async () => {
    const { store, storage, stored, opened } = setup({
      C: ["AE 2410"],
      D: ["AE 2320"],
    });
    await opened;
    moveCourse(store, storage, "AE 2320", D, termFile("2026-B"));
    expect(stored("2027-D")?.courses).toEqual([]);
    expect(stored("2026-B")?.courses).toEqual(["AE 2320"]);
    expect(store.getState().courses).toEqual(["AE 2410"]);
  });

  it("keeps the course where it was when storage keeps nothing", async () => {
    const { store, opened } = setup({ C: ["AE 2410"] });
    await opened;
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("The quota has been exceeded.");
      },
    };
    moveCourse(store, full, "AE 2410", C, D);
    moveCourse(store, null, "AE 2410", C, D);
    expect(store.getState().courses).toEqual(["AE 2410"]);
  });
});

describe("addToTerm", () => {
  it("adds a course to a term that isn't open, once", async () => {
    const { store, storage, stored, opened } = setup({ C: [] });
    await opened;
    expect(addToTerm(store, storage, "AE 2410", D)).toBe(true);
    expect(addToTerm(store, storage, "AE 2410", D)).toBe(true);
    expect(stored("2027-D")?.courses).toEqual(["AE 2410"]);
    expect(store.getState().courses).toEqual([]);
  });
});
