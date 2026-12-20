import { seatMergeBytes } from "@/lib/data/seatMerge";
import type { TermFile } from "@/lib/data/types";
import { EngineClient } from "@/lib/engine/EngineClient";
import type { SolveRequest, SolveResponse } from "@/lib/engine/types";
import { buildRequest } from "@/lib/store/buildRequest";
import type { Draft } from "@/lib/store/types";
import { unavailableProfessorResponse } from "@/lib/store/unavailableProfessorResponse";

type Engine = Pick<EngineClient, "loadTerm" | "solve">;

/** The request that counts a term's schedules, or null when it has no courses. Only the counts are read. */
export function checkRequest(
  term: TermFile,
  draft: Draft,
): SolveRequest | null {
  const request = buildRequest({ ...draft, term });
  return request && { ...request, limits: { maxSchedules: 1 } };
}

/** One request at a time, since loading a term replaces the one before. Answers are kept; failed ones are tried again. */
export function createTermChecker(engine: Engine) {
  let queue: Promise<unknown> = Promise.resolve();
  let loaded: string | null = null;
  const answers = new Map<string, Promise<SolveResponse>>();

  async function solve(term: TermFile, request: SolveRequest) {
    try {
      if (loaded !== term.term.id) {
        loaded = null;
        const result = await engine.loadTerm(
          term.term.id,
          seatMergeBytes(term),
        );
        if (!result.ok) throw new Error(result.error.message);
        loaded = term.term.id;
      }
      const ask = (next: SolveRequest) => engine.solve(next);
      const response = await (unavailableProfessorResponse(
        request,
        term,
        ask,
      ) ?? ask(request));
      if (!response.ok) throw new Error(response.error.message);
      return response;
    } catch (error) {
      // A crashed worker comes back empty, so the next check loads its term again.
      loaded = null;
      throw error;
    }
  }

  return (term: TermFile, request: SolveRequest): Promise<SolveResponse> => {
    const key = JSON.stringify([term.term.id, request]);
    let answer = answers.get(key);
    if (!answer) {
      answer = queue.then(() => solve(term, request));
      answers.set(key, answer);
      queue = answer.catch(() => answers.delete(key));
    }
    return answer;
  };
}

/** The first codes, up to `limit`, that still leave a schedule when each is added to the draft on its own. */
export async function firstFits(
  term: TermFile,
  draft: Draft,
  codes: readonly string[],
  limit: number,
  check: (term: TermFile, request: SolveRequest) => Promise<SolveResponse>,
  cancelled = () => false,
): Promise<string[]> {
  const fits: string[] = [];
  for (const code of codes) {
    if (cancelled() || fits.length === limit) break;
    const request = checkRequest(term, {
      ...draft,
      courses: [...draft.courses, code],
    });
    const response = request && (await check(term, request).catch(() => null));
    if (response?.ok && response.total > 0) fits.push(code);
  }
  return fits;
}

let shared: ReturnType<typeof createTermChecker> | null = null;

/** Its own engine worker, so the planner's term stays loaded in the shared one. */
export function checkTerm(
  term: TermFile,
  request: SolveRequest,
): Promise<SolveResponse> {
  shared ??= createTermChecker(new EngineClient());
  return shared(term, request);
}
