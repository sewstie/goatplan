"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useShallow } from "zustand/react/shallow";
import { ArrowClockwise } from "@phosphor-icons/react/ssr";
import { useYearFiles } from "@/components/courses/useYearFiles";
import { Button } from "@/components/ui/Button";
import type { ListboxOption } from "@/components/ui/Listbox";
import {
  storedDraft,
  usePlanner,
  usePlannerStore,
  type Draft,
} from "@/lib/store";
import { browserStorage, emptyDraft, sanitizeDraft } from "@/lib/store/draft";
import { addToTerm, moveCourse } from "@/lib/year/moveCourse";
import { useYearSuggestions } from "./useYearSuggestions";
import { yearCourseId } from "./YearCourseRow";
import { YearTermCard } from "./YearTermCard";

const SEARCH_ID = "tutorial-search";

export function YearPlan() {
  const store = usePlannerStore();
  const termId = usePlanner((state) => state.termId);
  const termStatus = usePlanner((state) => state.termStatus);
  const termError = usePlanner((state) => state.termError);
  const openDraft: Draft = usePlanner(
    useShallow((state) => ({
      courses: state.courses,
      preferences: state.preferences,
      locks: state.locks,
      professorByCourse: state.professorByCourse,
      sortPreset: state.sortPreset,
      alternatives: state.alternatives,
    })),
  );
  const canMove = usePlanner(
    (state) => state.termStatus === "ready" && !state.savedPlanId,
  );
  const setTerm = usePlanner((state) => state.setTerm);
  const init = usePlanner((state) => state.init);
  const storage = browserStorage();
  // Bumped after a change, so the other terms' drafts are read again.
  const [, setChanges] = useState(0);
  const searchAfterLoad = useRef<string | null>(null);
  const focusAfterChange = useRef<string | null>(null);

  // Ended terms come too when this year's data keeps their files.
  const { year, loaded: files } = useYearFiles();
  // Read on every render, since the planner writes them too. The open term's is the store's.
  const drafts: Record<string, Draft> = Object.fromEntries(
    year.map((term) => {
      const file = files[term.id];
      if (term.id === termId) return [term.id, openDraft];
      // An ended term shows its saved draft even without its file: there's nothing to check it against.
      const draft =
        typeof file === "object" || term.ended ? storedDraft(term.id) : null;
      return [
        term.id,
        draft && typeof file === "object"
          ? sanitizeDraft(draft, file)
          : (draft ?? emptyDraft()),
      ];
    }),
  );
  const suggestions = useYearSuggestions(year, files, drafts, canMove);

  useEffect(() => {
    if (searchAfterLoad.current !== termId || termStatus !== "ready") return;
    searchAfterLoad.current = null;
    document.getElementById(SEARCH_ID)?.focus();
  });

  useEffect(() => {
    const id = focusAfterChange.current;
    if (!id) return;
    focusAfterChange.current = null;
    document.getElementById(id)?.focus();
  });

  function termOptions(code: string): ListboxOption[] {
    return year.flatMap((term) => {
      const file = files[term.id];
      if (
        typeof file !== "object" ||
        !file.courses.some((course) => course.code === code)
      )
        return [];
      return term.ended
        ? [{ value: term.id, label: `${term.name} (ended)`, disabled: true }]
        : [{ value: term.id, label: term.name }];
    });
  }

  function changed(code: string, to: string) {
    focusAfterChange.current = yearCourseId(to, code);
    setChanges((count) => count + 1);
  }

  function move(code: string, from: string, to: string) {
    const fromFile = files[from];
    const toFile = files[to];
    if (typeof fromFile !== "object" || typeof toFile !== "object") return;
    moveCourse(store, storage, code, fromFile, toFile);
    changed(code, to);
  }

  function add(code: string, to: string) {
    const file = files[to];
    if (typeof file !== "object") return;
    addToTerm(store, storage, code, file);
    changed(code, to);
  }

  function search(id: string) {
    if (id === termId) {
      document.getElementById(SEARCH_ID)?.focus();
      return;
    }
    searchAfterLoad.current = id;
    void setTerm(id);
  }

  if (year.length === 0)
    return termStatus === "error" ? (
      <div role="alert" className="flex flex-col items-start gap-10 p-20">
        <p className="text-10 leading-16">
          {termError ?? "Couldn’t load the terms."}
        </p>
        <Button
          size="sm"
          icon={<ArrowClockwise aria-hidden />}
          onClick={() => void init()}
        >
          Retry
        </Button>
      </div>
    ) : (
      <p className="p-20 text-10 leading-16 text-ink-muted">Loading terms…</p>
    );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {suggestions.needsMajor && (
        <p className="px-12 pt-12 text-10 leading-16 text-ink-muted">
          Pick your major in{" "}
          <Link
            href="/degree"
            className="rounded-badge font-600 text-accent underline"
          >
            My degree
          </Link>{" "}
          to see suggested courses.
        </p>
      )}
      <div className="grid gap-8 p-12 tablet:grid-cols-2 desk:grid-cols-4">
        {year.map((term) => (
          <YearTermCard
            key={term.id}
            term={term}
            file={files[term.id]}
            draft={drafts[term.id]}
            open={term.id === termId}
            suggested={suggestions.suggested(term)}
            closes={suggestions.closes}
            termOptions={termOptions}
            canMove={canMove}
            onMove={(code, to) => move(code, term.id, to)}
            onAdd={() => search(term.id)}
            onAddSuggestion={(code) => add(code, term.id)}
            onSee={() => {
              if (term.id !== termId) void setTerm(term.id);
            }}
          />
        ))}
      </div>
    </div>
  );
}
