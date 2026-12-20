import type { TermSummary } from "@/lib/data/types";
import { parseTerm, termRank, type TermName } from "@/lib/degree/terms";

export interface YearTerm {
  id: string;
  name: string;
  year: number;
  /** Null when the term has ended or WPI hasn't posted it yet. */
  summary: TermSummary | null;
  ended: boolean;
}

/** A, B, C and D of the academic year that holds `termId`. A and B are in the fall, C and D in the spring. */
export function yearTerms(
  terms: readonly TermSummary[],
  termId: string,
): YearTerm[] {
  const open = parseTerm(termId);
  if (!open) return [];
  const fall =
    open.letter === "A" || open.letter === "B" ? open.year : open.year - 1;
  const first = parseTerm(terms[0]?.id);
  return (["A", "B", "C", "D"] as const).map((letter) => {
    const term: TermName = { letter, year: letter < "C" ? fall : fall + 1 };
    const id = `${term.year}-${letter}`;
    return {
      id,
      name: `${letter} Term`,
      year: term.year,
      summary: terms.find((item) => item.id === id) ?? null,
      ended: first !== null && termRank(term) < termRank(first),
    };
  });
}
