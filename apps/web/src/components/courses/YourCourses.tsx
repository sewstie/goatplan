"use client";

import { useEffect, useId, useRef, type RefObject } from "react";
import { useShallow } from "zustand/react/shallow";
import { focusDetails } from "@/components/shell/detailsFocus";
import { COURSE_COLORS, courseSlot } from "@/components/ui/courseColors";
import type { Course } from "@/lib/data/types";
import { selectChosenSections, usePlanner, usePlannerStore } from "@/lib/store";
import { browserStorage } from "@/lib/store/draft";
import { moveCourse } from "@/lib/year/moveCourse";
import { CourseListSkeleton } from "./CourseListSkeleton";
import { CourseRow } from "./CourseRow";
import { courseCredits, formatCredits, rowSections } from "./courseSummary";
import { termPills } from "./coursePills";
import { useYearFiles } from "./useYearFiles";

function EmptyText({ lines }: { lines: [string, string] }) {
  return (
    <p className="px-2 pt-7 pb-8 text-11 leading-18-7 text-ink-muted">
      {lines[0]}
      <br />
      {lines[1]}
    </p>
  );
}

/** "Your courses": the planned courses with their sections, a count and the credit total. */
export function YourCourses({
  searchRef,
}: {
  searchRef: RefObject<HTMLInputElement | null>;
}) {
  const termStatus = usePlanner((state) => state.termStatus);
  const term = usePlanner((state) => state.term);
  const codes = usePlanner((state) => state.courses);
  const locks = usePlanner((state) => state.locks);
  const removeCourse = usePlanner((state) => state.removeCourse);
  const chosen = usePlanner(useShallow(selectChosenSections));
  const selected = usePlanner((state) => state.selectedCourse);
  const selectCourse = usePlanner((state) => state.selectCourse);
  const store = usePlannerStore();
  const canMove = usePlanner(
    (state) => state.termStatus === "ready" && !state.savedPlanId,
  );
  const { year, files, termId } = useYearFiles();
  const listRef = useRef<HTMLUListElement>(null);
  const focusAfterRemove = useRef<string | null>(null);
  const headingId = useId();

  const ready = termStatus === "ready" && term !== null;
  const courses = ready
    ? codes.flatMap(
        (code) => term.courses.find((course) => course.code === code) ?? [],
      )
    : [];

  const rows = courses.map((course: Course) => {
    const sections = rowSections(
      course,
      chosen[course.code],
      locks[course.code],
    );
    return { course, sections, credits: courseCredits(course, sections) };
  });
  const counted = rows.flatMap((row) => row.credits ?? []);
  const count = `${codes.length} selected${counted.length > 0 ? ` · ${formatCredits(counted.reduce((a, b) => a + b, 0))}` : ""}`;

  useEffect(() => {
    const target = focusAfterRemove.current;
    if (target === null) return;
    focusAfterRemove.current = null;
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-course-row="${CSS.escape(target)}"]`,
    );
    (row ?? searchRef.current)?.focus();
  }, [codes, searchRef]);

  function focusNextRow(code: string) {
    const index = codes.indexOf(code);
    focusAfterRemove.current = codes[index + 1] ?? codes[index - 1] ?? "";
  }

  function remove(code: string) {
    focusNextRow(code);
    removeCourse(code);
  }

  function move(code: string, to: string) {
    const toFile = files[to];
    if (!term || !toFile || typeof toFile !== "object") return;
    focusNextRow(code);
    moveCourse(store, browserStorage(), code, term, toFile);
  }

  return (
    <section aria-labelledby={headingId} className="flex shrink-0 flex-col">
      <div className="flex flex-wrap items-end justify-between gap-x-8 pb-10">
        <h2
          id={headingId}
          className="text-11 leading-15-95 font-650 whitespace-nowrap"
        >
          Your courses
        </h2>
        <span className="text-8 leading-13 font-450 whitespace-nowrap text-ink-muted">
          {count}
        </span>
      </div>
      {termStatus === "error" ? (
        <EmptyText
          lines={["Your courses will appear here", "once sections load."]}
        />
      ) : !ready ? (
        <CourseListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyText
          lines={[
            "Your courses will appear here.",
            "Search above to get started.",
          ]}
        />
      ) : (
        <ul ref={listRef} className="flex flex-col gap-5">
          {rows.map(({ course }) => (
            <CourseRow
              key={course.code}
              code={course.code}
              title={course.title}
              swatch={COURSE_COLORS[courseSlot(codes, course.code)].swatch}
              locked={(locks[course.code]?.length ?? 0) > 0}
              selected={course.code === selected}
              onSelect={(fromKeyboard) => {
                selectCourse(course.code);
                if (fromKeyboard) focusDetails();
              }}
              onRemove={() => remove(course.code)}
              pills={termPills(course.code, year, files, termId)}
              canMove={canMove}
              onMove={(to) => move(course.code, to)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
