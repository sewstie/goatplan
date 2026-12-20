import { optionOpenSeats } from "@/lib/data/seats";
import type { Course, TermFile } from "@/lib/data/types";
import type { YearTerm } from "@/lib/year/yearTerms";

export type TermPillState = "open" | "full" | "none" | "loading" | "unknown";

export interface TermPill {
  id: string;
  letter: string;
  name: string;
  state: TermPillState;
  ended: boolean;
  current: boolean;
}

/** A term's file, "error" when it failed to load, null when the term has no file, undefined while loading. */
export type YearFiles = Record<string, TermFile | "error" | null | undefined>;

function hasOpenSeats(course: Course): boolean {
  const sections = new Map(course.sections.map((s) => [s.id, s]));
  return course.options.some(
    (option) =>
      optionOpenSeats(option.flatMap((id) => sections.get(id) ?? [])) > 0,
  );
}

/** One pill per term of the year: whether `code` is offered there and has a seat left in some option. */
export function termPills(
  code: string,
  year: readonly YearTerm[],
  files: YearFiles,
  termId: string | null,
): TermPill[] {
  return year.map((term) => {
    const file = files[term.id];
    const course =
      file && typeof file === "object"
        ? file.courses.find((item) => item.code === code)
        : undefined;
    let state: TermPillState;
    if (file === undefined) state = "loading";
    else if (file === "error") state = "unknown";
    else if (!course) state = "none";
    else state = hasOpenSeats(course) ? "open" : "full";
    return {
      id: term.id,
      letter: term.id.slice(5),
      name: term.name,
      state,
      ended: term.ended,
      current: term.id === termId,
    };
  });
}

/** Letters of the terms still to come, other than the open one, that offer the course: ["A", "C"]. */
export function runsIn(pills: readonly TermPill[]): string[] {
  return pills
    .filter(
      (pill) =>
        !pill.ended &&
        !pill.current &&
        (pill.state === "open" || pill.state === "full"),
    )
    .map((pill) => pill.letter);
}

/** The open term's courses, then courses that only the year's other upcoming terms offer, each code once. */
export function yearCourses(
  courses: readonly Course[],
  year: readonly YearTerm[],
  files: YearFiles,
  termId: string | null,
): Course[] {
  const all = [...courses];
  const seen = new Set(courses.map((course) => course.code));
  for (const term of year) {
    const file = files[term.id];
    if (term.ended || term.id === termId || !file || file === "error") continue;
    for (const course of file.courses)
      if (!seen.has(course.code)) {
        seen.add(course.code);
        all.push(course);
      }
  }
  return all;
}
