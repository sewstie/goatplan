"use client";

import { useEffect, useState } from "react";
import { useTermFiles } from "@/components/year/useTermFiles";
import { loadTermIndex } from "@/lib/data/load";
import type { TermIndex } from "@/lib/data/types";
import { usePlanner } from "@/lib/store";
import { yearTerms } from "@/lib/year/yearTerms";
import type { YearFiles } from "./coursePills";

/** The open term's academic year and its term files, ended terms included when the data keeps them. */
export function useYearFiles() {
  const terms = usePlanner((state) => state.terms);
  const termId = usePlanner((state) => state.termId);
  const [years, setYears] = useState<TermIndex["years"]>();

  useEffect(() => {
    let live = true;
    loadTermIndex().then(
      (index) => live && setYears(index.years),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);

  const year = termId ? yearTerms(terms, termId) : [];
  const listed = years?.[String(year[0]?.year)] ?? [];
  const ids = year
    .filter((term) => term.summary || listed.includes(term.id.slice(5)))
    .map((term) => term.id);
  const loaded = useTermFiles(ids);
  const files: YearFiles = Object.fromEntries(
    year.map((term) => [
      term.id,
      ids.includes(term.id) ? loaded[term.id] : null,
    ]),
  );
  return { year, files, termId };
}
