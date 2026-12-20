"use client";

import { useId, type KeyboardEvent, type Ref } from "react";
import type { Course } from "@/lib/data/types";
import { usePlanner } from "@/lib/store";
import type { CourseFit } from "./courseFit";
import { courseCount } from "./courseSummary";
import { nextIndex } from "./listNavigation";
import { SearchResultCard } from "./SearchResultCard";
import { runsIn, termPills, type YearFiles } from "./coursePills";
import type { YearTerm } from "@/lib/year/yearTerms";

export type ShownResult = {
  course: Course;
  fit: CourseFit | null;
  added: boolean;
  countsToward?: readonly string[];
  /** The open term doesn't offer it; it came from the year's other terms. */
  elsewhere?: boolean;
};

type SearchResultsProps = {
  results: ShownResult[];
  total: number;
  onAdd(code: string): void;
  onLeave(): void;
  listRef: Ref<HTMLUListElement>;
  yearFiles: { year: YearTerm[]; files: YearFiles; termId: string | null };
  title?: string;
};

/** "Search results" and the result cards. Up and down arrows move between the Add buttons. */
export function SearchResults({
  results,
  total,
  onAdd,
  onLeave,
  listRef,
  yearFiles: { year, files, termId },
  title = "Search results",
}: SearchResultsProps) {
  const headingId = useId();
  const setTerm = usePlanner((state) => state.setTerm);

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onLeave();
      return;
    }
    const target = event.target as HTMLElement;
    if (!target.matches("[data-result-action]")) return;
    const actions = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        "[data-result-action]",
      ),
    ];
    const index = nextIndex(actions.indexOf(target), actions.length, event.key);
    if (index === null) return;
    event.preventDefault();
    if (index < 0) onLeave();
    else actions[index].focus();
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex shrink-0 flex-col pb-18"
    >
      <div className="flex items-end justify-between gap-8 pb-10">
        <h2 id={headingId} className="text-11 leading-15-95 font-650">
          {title}
        </h2>
        <span className="text-9 leading-13 font-450 text-ink-muted">
          {courseCount(total)}
        </span>
      </div>
      <ul ref={listRef} onKeyDown={onKeyDown} className="flex flex-col gap-5">
        {results.map(({ elsewhere, ...result }) => {
          const pills = termPills(result.course.code, year, files, termId);
          return (
            <SearchResultCard
              key={result.course.code}
              {...result}
              onAdd={onAdd}
              pills={pills}
              onPickTerm={(id) => void setTerm(id)}
              runsIn={elsewhere ? runsIn(pills) : undefined}
            />
          );
        })}
      </ul>
      {total > results.length && (
        <p className="px-2 pt-8 text-9 leading-14-4 text-ink-muted">
          Showing the first {results.length}. Type more to narrow the list.
        </p>
      )}
    </section>
  );
}
