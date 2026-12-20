import { describe, expect, it } from "vitest";
import type { TermFile } from "@/lib/data/types";
import { foundCourse, type HistoryCourse } from "@/lib/degree";
import { termFile } from "@/lib/store/testing/fixtures";
import { suggestCourses, yearPlans, type TermPlan } from "./suggest";

function offering(id: string, codes: string[]): TermFile {
  const base = termFile(id);
  return {
    ...base,
    courses: codes.map((code) => ({ ...base.courses[1], code, title: code })),
  };
}

const C = offering("2027-C", ["CS 1101", "EN 1251", "MA 1022", "PH 1120"]);
const D = offering("2027-D", [
  "CS 1101",
  "CS 2102",
  "CS 3133",
  "MA 1022",
  "HU 3900",
]);
const lines = (count: number) => ({
  lines: Array.from({ length: count }, (_, line) => line),
  checks: [],
});
const details = new Map([
  ["CS 1101", lines(1)],
  ["EN 1251", lines(2)],
  ["MA 1022", lines(2)],
  ["PH 1120", lines(1)],
  ["CS 2102", lines(1)],
  ["CS 3133", lines(1)],
  ["HU 3900", lines(1)],
  ["CS 4000", lines(3)],
]);
const taken = (code: string) => ({
  ...foundCourse({ code, title: code, credits: 3 }),
  term: "A Term 2026",
});
const withPlans = (history: HistoryCourse[], year: TermPlan[]) => [
  ...history,
  ...yearPlans(history, year),
];

describe("yearPlans", () => {
  it("adds the year's courses that the history doesn't list, each in its first term", () => {
    const plans = yearPlans(
      [taken("MA 1022")],
      [
        { file: C, courses: ["MA 1022", "CS 1101"] },
        { file: D, courses: ["CS 1101", "CS 2102"] },
      ],
    );
    expect(plans.map((course) => [course.code, course.term])).toEqual([
      ["CS 1101", "2027-C"],
      ["CS 2102", "2027-D"],
    ]);
    expect(plans[0].status).toBe("planned");
  });
});

describe("suggestCourses", () => {
  it("suggests what the term offers and isn't taken or planned in the year, best first", () => {
    const history = withPlans(
      [taken("PH 1120")],
      [
        { file: C, courses: [] },
        { file: D, courses: ["MA 1022"] },
      ],
    );
    expect(suggestCourses(details, history, C, 5)).toEqual([
      "CS 1101",
      "EN 1251",
    ]);
    expect(suggestCourses(details, history, C, 1)).toEqual(["CS 1101"]);
  });

  it("waits for a course's background, which a plan earlier in the year can give", () => {
    expect(suggestCourses(details, [], D, 5)).not.toContain("CS 2102");
    const sameTerm = withPlans([], [{ file: D, courses: ["CS 1101"] }]);
    expect(suggestCourses(details, sameTerm, D, 5)).not.toContain("CS 2102");
    const earlier = withPlans([], [{ file: C, courses: ["CS 1101"] }]);
    expect(suggestCourses(details, earlier, D, 5)).toContain("CS 2102");
  });

  it("doesn't take experience in place of a course the background lists", () => {
    expect(suggestCourses(details, [], D, 5)).not.toContain("CS 3133");
    const both = [taken("CS 2022"), taken("CS 2223")];
    expect(suggestCourses(details, both, D, 5)).toContain("CS 3133");
  });

  it("keeps the Inquiry Seminar back until five humanities courses come first", () => {
    expect(suggestCourses(details, [], D, 5)).not.toContain("HU 3900");
    const five = ["EN 1251", "EN 2251", "HI 1310", "HI 2310", "PY 1731"];
    expect(suggestCourses(details, five.map(taken), D, 5)).toContain("HU 3900");
  });
});
