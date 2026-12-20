import { optionOpenSeats } from "@/lib/data/seats";
import type { Course, TermFile } from "@/lib/data/types";
import type { YearTerm } from "@/lib/year/yearTerms";

export type TermPillState = "open" | "full" | "none" | "loading";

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
    const state: TermPillState =
      file === undefined
        ? "loading"
        : !course
          ? "none"
          : hasOpenSeats(course)
            ? "open"
            : "full";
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
