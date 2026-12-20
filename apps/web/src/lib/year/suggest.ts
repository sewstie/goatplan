import type { TermFile } from "@/lib/data/types";
import {
  foundCourse,
  parseTerm,
  seminarTooEarly,
  suggestions,
  type HistoryCourse,
} from "@/lib/degree";
import { preparation, ready } from "@/lib/degree/recommendations/background";

export interface TermPlan {
  file: TermFile;
  courses: readonly string[];
}

/** The year's planned courses that the history doesn't list yet, each in its first term. */
export function yearPlans(
  history: readonly HistoryCourse[],
  year: readonly TermPlan[],
): HistoryCourse[] {
  const known = new Set(history.map((course) => course.code));
  const plans: HistoryCourse[] = [];
  for (const { file, courses } of year)
    for (const course of file.courses)
      if (courses.includes(course.code) && !known.has(course.code)) {
        known.add(course.code);
        plans.push({
          ...foundCourse(course),
          status: "planned",
          term: file.term.id,
        });
      }
  return plans;
}

/** Courses this term offers that fill an open line or check, best first. A tracked background must be met, as on My degree. */
export function suggestCourses(
  details: ReadonlyMap<string, { lines: number[]; checks: string[] }>,
  history: readonly HistoryCourse[],
  file: TermFile,
  limit: number,
): string[] {
  const term = parseTerm(file.term.id);
  if (!term) return [];
  const known = new Set(history.map((course) => course.code));
  const offered = new Set(
    file.courses
      .filter((course) => course.sections.length > 0)
      .map((course) => course.code),
  );
  const prepared = (code: string) => {
    const background = preparation(code, history, term);
    return ready(background) || background.state === "unknown";
  };
  const open = [...details].filter(
    ([code]) =>
      offered.has(code) &&
      !known.has(code) &&
      !seminarTooEarly(code, history, term) &&
      prepared(code),
  );
  return suggestions(new Map(open), limit).map((item) => item.code);
}
