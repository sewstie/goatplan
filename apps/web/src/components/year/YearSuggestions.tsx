"use client";

import { useEffect, useId, useState } from "react";
import { SearchResultCard } from "@/components/courses/SearchResultCard";
import { cx } from "@/components/ui/cx";
import type { TermFile } from "@/lib/data/types";
import type { Draft } from "@/lib/store";
import { checkTerm, firstFits } from "@/lib/year/checkTerm";

const SHOWN = 3;

type YearSuggestionsProps = {
  file: TermFile;
  draft: Draft;
  /** Best first. The first ones that still leave a schedule are shown. */
  codes: readonly string[];
  closes: ReadonlyMap<string, string[]> | null;
  termName: string;
  onAdd(code: string): void;
};

export function YearSuggestions({
  file,
  draft,
  codes,
  closes,
  termName,
  onAdd,
}: YearSuggestionsProps) {
  const labelId = useId();
  const key = JSON.stringify([draft, codes]);
  const [answer, setAnswer] = useState<{ key: string; fits: string[] } | null>(
    null,
  );

  useEffect(() => {
    let live = true;
    const [asked, candidates] = JSON.parse(key) as [Draft, string[]];
    void firstFits(file, asked, candidates, SHOWN, checkTerm, () => !live).then(
      (fits) => {
        if (live) setAnswer({ key, fits });
      },
    );
    return () => {
      live = false;
    };
  }, [file, key]);

  const fresh = answer?.key === key;
  // While a change is checked, the last answer stays inert, so a course checked against the old plan can't be added.
  const fits =
    answer?.fits.filter((code) => fresh || codes.includes(code)) ?? [];
  if (fits.length === 0) return null;

  return (
    <div
      inert={!fresh}
      className={cx("flex flex-col gap-5", !fresh && "opacity-60")}
    >
      <h3 id={labelId} className="text-9 leading-13-5 font-650 text-ink-muted">
        Suggested for your degree
      </h3>
      <ul aria-labelledby={labelId} className="flex flex-col gap-5">
        {fits.map((code) => (
          <SearchResultCard
            key={code}
            course={file.courses.find((course) => course.code === code)!}
            fit={null}
            added={false}
            countsToward={closes?.get(code)}
            addLabel={`Add ${code} to ${termName}`}
            onAdd={onAdd}
          />
        ))}
      </ul>
    </div>
  );
}
