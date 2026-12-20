import type { StoreApi } from "zustand/vanilla";
import type { TermFile } from "@/lib/data/types";
import {
  emptyDraft,
  readDraft,
  sanitizeDraft,
  writeDraft,
  type DraftStorage,
} from "@/lib/store/draft";
import type { PlannerStore } from "@/lib/store/types";

/** Adds a course to a term's draft and says whether it's there now. The open term changes through the store. */
export function addToTerm(
  store: StoreApi<PlannerStore>,
  storage: DraftStorage | null,
  code: string,
  to: TermFile,
): boolean {
  const planner = store.getState();
  // The store ignores changes until its term is ready, which would leave the course in both terms or neither.
  if (planner.termStatus !== "ready" || planner.savedPlanId) return false;
  if (!to.courses.some((course) => course.code === code)) return false;

  if (to.term.id === planner.termId) {
    planner.addCourse(code);
    return store.getState().courses.includes(code);
  }
  const draft = readDraft(storage, to.term.id) ?? emptyDraft();
  if (!draft.courses.includes(code))
    writeDraft(storage, to.term.id, {
      ...draft,
      courses: [...draft.courses, code],
    });
  // Full or blocked storage keeps nothing.
  return readDraft(storage, to.term.id)?.courses.includes(code) ?? false;
}

/** Moves a course between terms' drafts. Its locks, professor and picked sections stay behind: they name the old term's sections. */
export function moveCourse(
  store: StoreApi<PlannerStore>,
  storage: DraftStorage | null,
  code: string,
  from: TermFile,
  to: TermFile,
): void {
  // Added first, so a course that can't be added stays where it was instead of being lost.
  if (from.term.id === to.term.id || !addToTerm(store, storage, code, to))
    return;

  const planner = store.getState();
  if (from.term.id === planner.termId) {
    planner.removeCourse(code);
    planner.dismissRemovedCourse();
  } else {
    const draft = readDraft(storage, from.term.id) ?? emptyDraft();
    const courses = draft.courses.filter((item) => item !== code);
    writeDraft(
      storage,
      from.term.id,
      sanitizeDraft({ ...draft, courses }, from),
    );
  }
}
