"use client";

import { useEffect, useId } from "react";
import { useShallow } from "zustand/react/shallow";
import { Plus, Warning } from "@phosphor-icons/react/ssr";
import { summaryText } from "@/components/schedule/scheduleCopy";
import { scheduleItems } from "@/components/schedule/scheduleItems";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { COURSE_COLORS, courseSlot } from "@/components/ui/courseColors";
import { cx } from "@/components/ui/cx";
import type { ListboxOption } from "@/components/ui/Listbox";
import type { TermFile } from "@/lib/data/types";
import { selectChosenSections, usePlanner, type Draft } from "@/lib/store";
import type { YearTerm } from "@/lib/year/yearTerms";
import { useTermCheck } from "./useTermCheck";
import { YearCourseRow } from "./YearCourseRow";
import { YearSuggestions } from "./YearSuggestions";
import { sharedBounds, weekBounds, type WeekBounds } from "./weekBounds";
import { YearWeek } from "./YearWeek";

type YearTermCardProps = {
  term: YearTerm;
  file: TermFile | "error" | undefined;
  /** Draw the week instead of the course list when there's a schedule. */
  weeks: boolean;
  /** Every drawn week's hours and days, so the four line up. */
  sharedWeek: WeekBounds | null;
  onWeekBounds(termId: string, bounds: WeekBounds | null): void;
  draft: Draft;
  /** The term the planner has open, the one the sidebar shows. */
  open: boolean;
  suggested: readonly string[];
  closes: ReadonlyMap<string, string[]> | null;
  termOptions(code: string): ListboxOption[];
  canMove: boolean;
  onMove(code: string, termId: string): void;
  onAdd(): void;
  onAddSuggestion(code: string): void;
  onSee(): void;
};

export function YearTermCard({
  term,
  file,
  weeks,
  sharedWeek,
  onWeekBounds,
  draft,
  open,
  suggested,
  closes,
  termOptions,
  canMove,
  onMove,
  onAdd,
  onAddSuggestion,
  onSee,
}: YearTermCardProps) {
  const { courses } = draft;
  const headingId = useId();
  const loaded = typeof file === "object" ? file : null;
  const { ended } = term;
  const check = useTermCheck(open || ended ? null : loaded, draft);
  const openChosen = usePlanner(useShallow(selectChosenSections));
  const planner = usePlanner(
    useShallow((state) => ({
      termStatus: state.termStatus,
      solveStatus: state.solveStatus,
      response: state.response,
    })),
  );
  const status = open ? planner : { termStatus: "ready" as const, ...check };
  const { response, solveStatus } = status;
  const summary = summaryText({
    ...status,
    termName: term.name,
    courseCount: courses.length,
    untimedCourses: 0,
    hasWaitlist: false,
  });
  // The summary alone says "2 courses" both while looking and after a failed check.
  const text =
    summary && courses.length > 0 && status.termStatus === "ready"
      ? solveStatus === "waiting" || solveStatus === "solving"
        ? `${summary} · finding schedules…`
        : solveStatus === "error" || response?.ok === false
          ? `${summary} · couldn’t check schedules`
          : summary
      : summary;
  const noFit =
    solveStatus === "done" &&
    response?.ok === true &&
    response.total === 0 &&
    !response.diagnosis?.unsure;

  const chosen = open
    ? openChosen
    : selectChosenSections({
        response,
        scheduleIndex: 0,
        alternatives: draft.alternatives,
      });
  const week =
    weeks && !ended
      ? scheduleItems(loaded, courses, chosen, draft.locks)
      : null;
  const showWeek = week !== null && week.classes.length > 0;
  const own = showWeek ? weekBounds(week.classes) : null;
  const ownKey = own && JSON.stringify(own);
  const drawn =
    own && (sharedBounds(sharedWeek ? [own, sharedWeek] : [own]) ?? own);
  useEffect(() => {
    onWeekBounds(term.id, ownKey ? (JSON.parse(ownKey) as WeekBounds) : null);
  }, [term.id, ownKey, onWeekBounds]);

  const note = !term.summary
    ? ended
      ? courses.length > 0
        ? null
        : "This term has ended."
      : "WPI hasn’t posted sections for this term yet."
    : file === "error"
      ? "Couldn’t load this term’s courses."
      : !loaded
        ? "Loading courses…"
        : null;

  return (
    <section
      aria-labelledby={headingId}
      aria-current={open || undefined}
      className={cx(
        "flex min-w-0 flex-col gap-10 rounded-tile border p-12",
        !term.summary
          ? "border-dashed border-line bg-surface-subtle"
          : open
            ? "border-accent bg-surface shadow-selected"
            : "border-card-line bg-surface",
      )}
    >
      <header className="flex flex-wrap items-center gap-6">
        <h2
          id={headingId}
          className={cx(
            "text-12 leading-17-4 font-650",
            !term.summary && "text-ink-soft",
          )}
        >
          {term.name} · {term.year}
        </h2>
        {ended && !note && <Badge>Ended</Badge>}
        {term.summary?.status === "in-progress" && (
          <span className="rounded-badge bg-accent px-5 py-1 text-8 leading-16 font-650 text-on-accent">
            Now
          </span>
        )}
      </header>
      {note ? (
        <p className="text-10 leading-16 text-ink-muted">{note}</p>
      ) : (
        <>
          {text && !ended && (
            <p
              className={cx(
                "flex items-start gap-5 text-10 leading-16",
                noFit ? "font-570 text-warning-ink" : "text-ink-muted",
              )}
            >
              {noFit && (
                <Warning
                  aria-hidden
                  weight="bold"
                  className="mt-2 size-12 shrink-0"
                />
              )}
              {text}
            </p>
          )}
          {showWeek && drawn && (
            <>
              <YearWeek
                items={week.classes}
                termName={term.name}
                bounds={drawn}
              />
              {week.untimed.length > 0 && (
                <p className="text-9 leading-13 text-ink-muted">
                  No set time:{" "}
                  {week.untimed.map((item) => item.courseCode).join(", ")}
                </p>
              )}
            </>
          )}
          {courses.length > 0 && !showWeek && (
            <ul className="flex flex-col gap-5">
              {courses.map((code) => (
                <YearCourseRow
                  key={code}
                  code={code}
                  title={
                    loaded?.courses.find((course) => course.code === code)
                      ?.title ?? ""
                  }
                  swatch={COURSE_COLORS[courseSlot(courses, code)].swatch}
                  termId={term.id}
                  terms={termOptions(code)}
                  disabled={!canMove}
                  ended={ended}
                  onMove={(to) => onMove(code, to)}
                />
              ))}
            </ul>
          )}
          {loaded && suggested.length > 0 && (
            <YearSuggestions
              file={loaded}
              draft={draft}
              codes={suggested}
              closes={closes}
              termName={term.name}
              onAdd={onAddSuggestion}
            />
          )}
          {!ended && (
            <div className="flex flex-wrap gap-6 pt-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<Plus aria-hidden />}
                aria-label={`Add courses to ${term.name}`}
                onClick={onAdd}
              >
                Add courses
              </Button>
              {courses.length > 0 && (
                <ButtonLink
                  href="/"
                  variant="secondary"
                  size="sm"
                  aria-label={`See schedule for ${term.name}`}
                  onClick={onSee}
                >
                  See schedule
                </ButtonLink>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
