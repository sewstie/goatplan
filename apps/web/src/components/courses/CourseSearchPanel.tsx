"use client";

import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { useCourseGaps } from "@/lib/degree";
import { selectChosenSections, usePlanner } from "@/lib/store";
import { normalizeCourseCode } from "./courseCode";
import { courseFit } from "./courseFit";
import { yearCourses } from "./coursePills";
import { courseCount } from "./courseSummary";
import { NoMatchMessage } from "./NoMatchMessage";
import { NotOfferedMessage } from "./NotOfferedMessage";
import { joinTermNames } from "./otherTerms";
import { SearchBox } from "./SearchBox";
import {
  buildSearchIndex,
  searchCourses,
  suggestCourseCode,
} from "./searchCourses";
import { SearchResults } from "./SearchResults";
import { useTermsWithCourse } from "./useTermsWithCourse";
import { useYearFiles } from "./useYearFiles";
import { YourCourses } from "./YourCourses";
import { ViewedSavedCourses } from "./ViewedSavedCourses";

/** Results past this many are counted but not drawn; typing more narrows them down. */
const MAX_RESULTS = 50;

const SCOPES = [
  { value: "term", label: "This term" },
  { value: "year", label: "Whole year" },
] as const;

/** The search box, search results and "Your courses" (div.app-3.md, div.app-4.md, div.app-5.md). */
export function CourseSearchPanel() {
  const saved = usePlanner((state) => state.savedPlanId !== null);
  const [query, setQuery] = useState("");
  /** Said to screen readers after an add, like "AE 2320 added." */
  const [notice, setNotice] = useState("");
  const [scope, setScope] = useState<"term" | "year">("term");
  const search = useDeferredValue(query).trim();

  const termStatus = usePlanner((state) => state.termStatus);
  const term = usePlanner((state) => state.term);
  const termName = usePlanner(
    (state) => state.terms.find((item) => item.id === state.termId)?.name ?? "",
  );
  const planned = usePlanner((state) => state.courses);
  const locks = usePlanner((state) => state.locks);
  const preferences = usePlanner((state) => state.preferences);
  const chosen = usePlanner(useShallow(selectChosenSections));
  const addCourse = usePlanner((state) => state.addCourse);
  const setTerm = usePlanner((state) => state.setTerm);

  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focusSearchAfterLoad = useRef(false);
  const resultsId = useId();

  const ready = termStatus === "ready" && term !== null;
  const yearFiles = useYearFiles();
  const pool = useMemo(
    () =>
      !term
        ? []
        : scope === "year"
          ? yearCourses(
              term.courses,
              yearFiles.year,
              yearFiles.files,
              yearFiles.termId,
            )
          : term.courses,
    [term, scope, yearFiles.year, yearFiles.files, yearFiles.termId],
  );
  const index = useMemo(() => buildSearchIndex(pool), [pool]);
  const matches = useMemo(
    () => (ready && search ? searchCourses(index, search) : []),
    [ready, index, search],
  );
  const gaps = useCourseGaps(ready ? term.courses : null, planned);
  const closes = gaps?.closes ?? null;

  const shown = useMemo(() => {
    if (!term) return [];
    const courses = planned.flatMap(
      (code) => term.courses.find((course) => course.code === code) ?? [],
    );
    const plan = { courses, chosen, locks, preferences };
    return matches.slice(0, MAX_RESULTS).map(({ course }) => {
      const isAdded = planned.includes(course.code);
      const elsewhere = !term.courses.includes(course);
      return {
        course,
        added: isAdded,
        fit: isAdded || elsewhere ? null : courseFit(course, plan),
        countsToward: closes?.get(course.code),
        elsewhere,
      };
    });
  }, [term, planned, chosen, locks, preferences, matches, closes]);

  const code = normalizeCourseCode(search);
  const missingCode =
    ready && matches.length === 0 && code !== null ? code : null;
  const runsIn = useTermsWithCourse(missingCode);
  const notOffered =
    missingCode !== null && runsIn !== null && runsIn.length > 0;
  const showResults = ready && search !== "";
  const waiting = missingCode !== null && runsIn === null;

  let status = "";
  if (showResults && matches.length > 0)
    status = `${courseCount(matches.length)} found.`;
  else if (showResults && notOffered)
    status = `${missingCode} isn’t offered in ${termName}. It runs in ${joinTermNames(runsIn)}.`;
  else if (showResults && !waiting) status = `No course matches ‘${search}’.`;

  function changeQuery(value: string) {
    setQuery(value);
    setNotice("");
  }

  function add(courseCode: string) {
    addCourse(courseCode);
    setNotice(`${courseCode} added.`);
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "Enter") {
      const exact = normalizeCourseCode(query);
      if (
        event.key === "Enter" &&
        ready &&
        exact &&
        term.courses.some((course) => course.code === exact)
      ) {
        event.preventDefault();
        if (planned.includes(exact)) {
          setNotice(`${exact} is already in your courses.`);
        } else {
          add(exact);
          setQuery("");
        }
        return;
      }
      const first = listRef.current?.querySelector<HTMLElement>(
        "[data-result-action]",
      );
      if (first) {
        event.preventDefault();
        first.focus();
      }
    } else if (event.key === "Escape" && query) {
      event.preventDefault();
      changeQuery("");
    }
  }

  // The search box is disabled while a term loads, so it can't take focus any sooner.
  useEffect(() => {
    if (termStatus === "loading" || !focusSearchAfterLoad.current) return;
    focusSearchAfterLoad.current = false;
    if (document.activeElement === document.body) searchRef.current?.focus();
  }, [termStatus]);

  if (saved) return <ViewedSavedCourses />;

  return (
    <>
      <SearchBox
        inputRef={searchRef}
        value={query}
        onChange={changeQuery}
        onKeyDown={onSearchKeyDown}
        disabled={!ready}
        resultsId={resultsId}
      />
      <div className="pt-6 pb-14">
        <SegmentedSwitch<"term" | "year">
          label="Search in"
          options={SCOPES}
          value={scope}
          onChange={setScope}
          fullWidth
        />
      </div>
      <div id={resultsId} className="flex shrink-0 flex-col">
        {showResults &&
          (matches.length > 0 ? (
            <SearchResults
              listRef={listRef}
              results={shown}
              total={matches.length}
              onAdd={add}
              onLeave={() => searchRef.current?.focus()}
              yearFiles={yearFiles}
            />
          ) : notOffered ? (
            <NotOfferedMessage
              code={missingCode}
              termName={termName}
              runsIn={runsIn}
              onSwitch={(termId) => {
                focusSearchAfterLoad.current = true;
                void setTerm(termId);
              }}
            />
          ) : (
            <NoMatchMessage
              query={search}
              suggestion={suggestCourseCode(search, term.courses)}
            />
          ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {notice} {status}
      </p>
      <div data-guide-slot="courses" className="pb-20 empty:hidden" />
      <YourCourses searchRef={searchRef} />
    </>
  );
}
