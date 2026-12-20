"use client";

import { Check, Plus } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cx } from "@/components/ui/cx";
import type { Course } from "@/lib/data/types";
import type { CourseFit } from "./courseFit";
import { formatCredits } from "./courseSummary";
import { FitBadge } from "./FitBadge";
import type { TermPill } from "./coursePills";
import { TermPills } from "./TermPills";

type SearchResultCardProps = {
  course: Course;
  fit: CourseFit | null;
  added: boolean;
  countsToward?: readonly string[];
  addLabel?: string;
  onAdd(code: string): void;
  /** A to D of the year. A click opens that term in the planner. */
  pills?: TermPill[];
  onPickTerm?(termId: string): void;
  /** Set when the open term doesn't offer the course: the letters of the terms that do. */
  runsIn?: string[];
};

/** A course in the search results: code, Add, title, credits and fit badge. */
export function SearchResultCard({
  course,
  fit,
  added,
  countsToward,
  addLabel = `Add ${course.code}`,
  onAdd,
  pills,
  onPickTerm,
  runsIn,
}: SearchResultCardProps) {
  return (
    <li
      className={cx(
        "flex flex-col gap-4 rounded-control border p-9",
        runsIn
          ? "border-dashed border-line bg-surface-subtle text-ink-muted"
          : "border-line",
      )}
    >
      <div className="flex min-h-21 items-center justify-between gap-8">
        <h3 className="text-11 leading-15-95 font-700">{course.code}</h3>
        {runsIn ? (
          <span className="text-9 leading-13 font-570">
            Runs in {runsIn.join(", ")}.
          </span>
        ) : (
          <Button
            variant="soft"
            size="xs"
            icon={added ? <Check aria-hidden /> : <Plus aria-hidden />}
            aria-label={added ? `${course.code} added` : addLabel}
            aria-disabled={added || undefined}
            onClick={() => !added && onAdd(course.code)}
            data-result-action
          >
            {added ? "Added" : "Add"}
          </Button>
        )}
      </div>
      <p className="text-10 leading-14-5">{course.title}</p>
      {course.credits !== null && (
        <p className="text-9 leading-13-5 text-ink-muted">
          {formatCredits(course.credits)}
        </p>
      )}
      {pills && onPickTerm && (
        <TermPills
          code={course.code}
          pills={pills}
          action="switch"
          onPick={onPickTerm}
          className="mt-3"
          arrowStop={runsIn !== undefined}
        />
      )}
      {fit && (
        <div className="mt-5 flex">
          <FitBadge fit={fit} />
        </div>
      )}
      {countsToward && (
        <div className="flex flex-wrap gap-4">
          {countsToward.map((name) => (
            <Badge key={name} tone="accent" className="whitespace-normal!">
              Counts toward: {name}
            </Badge>
          ))}
        </div>
      )}
    </li>
  );
}
