"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { TermFile } from "@/lib/data/types";
import {
  foundCourse,
  getDegreeSource,
  useDegree,
  type HistoryCourse,
} from "@/lib/degree";
import { createGapSource, type GapSource } from "@/lib/degree/courseGaps";
import { getEngineClient } from "@/lib/engine";
import type { Draft } from "@/lib/store";
import { suggestCourses, yearPlans } from "@/lib/year/suggest";
import type { YearTerm } from "@/lib/year/yearTerms";

// WPI's usual load is three 3-credit courses a term, so a full term gets no suggestions.
const FULL_LOAD = 9;
const CANDIDATES = 8;

// Not the shared source: the sidebar's search keeps that one on the open term.
let source: GapSource | null = null;
const yearGaps = () =>
  (source ??= createGapSource({
    degree: getDegreeSource(),
    engine: getEngineClient(),
  }));
const subscribe = (listener: () => void) => yearGaps().subscribe(listener);
const getSnapshot = () => yearGaps().getSnapshot();
const nothing = () => null;

/** Courses to suggest for each term: they fill a line or check that the history and the year's plans leave open. */
export function useYearSuggestions(
  year: readonly YearTerm[],
  files: Readonly<Record<string, TermFile | "error">>,
  drafts: Readonly<Record<string, Draft>>,
  canAdd: boolean,
) {
  const degree = useDegree();
  const gaps = useSyncExternalStore(subscribe, getSnapshot, nothing);
  const history = degree?.history.courses ?? [];
  const plans = yearPlans(
    history,
    year.flatMap((term) => {
      const file = files[term.id];
      return typeof file === "object"
        ? [{ file, courses: drafts[term.id].courses }]
        : [];
    }),
  );
  const planKey = JSON.stringify(plans);

  useEffect(() => {
    const courses = new Map(
      Object.values(files).flatMap((file) =>
        typeof file === "object"
          ? file.courses.map((course) => [course.code, course] as const)
          : [],
      ),
    );
    if (courses.size > 0)
      yearGaps().setOpenTerm({
        courses: [...courses.values()],
        planned: [],
        alsoPlanned: JSON.parse(planKey) as HistoryCourse[],
      });
  }, [files, planKey]);

  function suggested(term: YearTerm): string[] {
    const file = files[term.id];
    if (
      term.summary?.status !== "upcoming" ||
      !canAdd ||
      !gaps?.details ||
      typeof file !== "object"
    )
      return [];
    const credits = file.courses
      .filter((course) => drafts[term.id].courses.includes(course.code))
      .reduce((sum, course) => sum + foundCourse(course).credits, 0);
    if (credits >= FULL_LOAD) return [];
    return suggestCourses(
      gaps.details,
      [...history, ...plans],
      file,
      CANDIDATES,
    );
  }

  return {
    needsMajor: degree?.selectedSheetId === null,
    closes: gaps?.closes ?? null,
    suggested,
  };
}
