"use client";

import { useEffect, useState } from "react";
import type { TermFile } from "@/lib/data/types";
import type { SolveRequest, SolveResponse } from "@/lib/engine/types";
import type { Draft, SolveStatus } from "@/lib/store/types";
import { checkRequest, checkTerm } from "@/lib/year/checkTerm";

type Answer = { key: string; response: SolveResponse | null };

/** How a term that isn't open in the planner fits, counted on an engine of its own. Idle without courses. */
export function useTermCheck(
  term: TermFile | null,
  draft: Draft,
): { solveStatus: SolveStatus; response: SolveResponse | null } {
  const request = term && checkRequest(term, draft);
  const key = term && request && JSON.stringify([term.term.id, request]);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!term || !key) return;
    let live = true;
    const keep = (response: SolveResponse | null) => {
      if (live) setAnswer({ key, response });
    };
    const [, sent] = JSON.parse(key) as [string, SolveRequest];
    checkTerm(term, sent).then(keep, () => keep(null));
    return () => {
      live = false;
    };
  }, [term, key]);

  if (!key) return { solveStatus: "idle", response: null };
  if (answer?.key !== key) return { solveStatus: "solving", response: null };
  return answer.response
    ? { solveStatus: "done", response: answer.response }
    : { solveStatus: "error", response: null };
}
