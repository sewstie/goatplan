import { describe, expect, it } from "vitest";
import type { TermFile } from "@/lib/data/types";
import { termSummary } from "@/lib/store/testing/fixtures";
import { yearTerms } from "@/lib/year/yearTerms";
import { runsIn, termPills, yearCourses } from "./coursePills";
import { ae2320, cs2102, cs3013 } from "./testing/courses";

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

describe("runsIn", () => {
  it("names the upcoming terms that offer the course, not ended or open ones", () => {
    const pills = termPills(
      "CS 2102",
      year,
      {
        "2026-A": file("2026-A", [cs2102]),
        "2027-C": file("2027-C", [ae2320]),
        "2027-D": file("2027-D", [full]),
      },
      "2027-C",
    );
    expect(runsIn(pills)).toEqual(["D"]);
  });
});

describe("yearCourses", () => {
  it("adds courses only upcoming terms offer, once each, after the open term's", () => {
    const pool = yearCourses(
      [ae2320],
      year,
      {
        "2026-A": file("2026-A", [cs3013]),
        "2027-C": file("2027-C", [ae2320]),
        "2027-D": file("2027-D", [ae2320, cs2102]),
      },
      "2027-C",
    );
    expect(pool.map((course) => course.code)).toEqual(["AE 2320", "CS 2102"]);
  });

  it("skips terms still loading or that failed", () => {
    expect(
      yearCourses([ae2320], year, { "2027-D": "error" }, "2027-C"),
    ).toEqual([ae2320]);
  });
});
