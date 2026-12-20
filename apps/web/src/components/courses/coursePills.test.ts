import { describe, expect, it } from "vitest";
import type { TermFile } from "@/lib/data/types";
import { termSummary } from "@/lib/store/testing/fixtures";
import { yearTerms } from "@/lib/year/yearTerms";
import { termPills } from "./coursePills";
import { ae2320, cs2102 } from "./testing/courses";

const year = yearTerms(
  ["2027-C", "2027-D"].map((id) => termSummary(id)),
  "2027-C",
);

const file = (id: string, courses: TermFile["courses"]): TermFile => ({
  term: termSummary(id),
  generatedAt: "2026-12-19T00:00:00Z",
  courses,
});

const full = {
  ...cs2102,
  sections: cs2102.sections.map((s) => ({ ...s, enrolled: s.capacity })),
};

describe("termPills", () => {
  it("colors each term by seats, dims ended ones and marks the open term", () => {
    const pills = termPills(
      "CS 2102",
      year,
      {
        "2026-A": file("2026-A", [cs2102]),
        "2026-B": file("2026-B", [ae2320]),
        "2027-C": file("2027-C", [full]),
        "2027-D": undefined,
      },
      "2027-C",
    );
    expect(
      pills.map(({ letter, state, ended, current }) => [
        letter,
        state,
        ended,
        current,
      ]),
    ).toEqual([
      ["A", "open", true, false],
      ["B", "none", true, false],
      ["C", "full", false, true],
      ["D", "loading", false, false],
    ]);
  });

  it("says not offered for a term with no file or one that failed to load", () => {
    const pills = termPills(
      "CS 2102",
      year,
      { "2026-A": null, "2026-B": "error" },
      null,
    );
    expect(pills.slice(0, 2).map((pill) => pill.state)).toEqual([
      "none",
      "none",
    ]);
  });

  it("counts a course as full when every option has a full section", () => {
    const [lecture, ...labs] = ae2320.sections;
    const lectureFull = {
      ...ae2320,
      sections: [{ ...lecture, enrolled: lecture.capacity }, ...labs],
    };
    const [, , c] = termPills(
      "AE 2320",
      year,
      { "2027-C": file("2027-C", [lectureFull]) },
      null,
    );
    expect(c.state).toBe("full");
  });
});
