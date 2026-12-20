import type { Course } from "@/lib/data/types";

// Plain text order: WPI numbers have four digits, so 4033 < 411X < 4120, where a numeric sort reads 411X as 411.
const byCode = new Intl.Collator("en");

/** Each subject code with how many courses it has, A to Z. */
export function departments(
  courses: readonly Course[],
): { subject: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const course of courses)
    counts.set(course.subject, (counts.get(course.subject) ?? 0) + 1);
  return [...counts]
    .map(([subject, count]) => ({ subject, count }))
    .sort((a, b) => byCode.compare(a.subject, b.subject));
}

/** A subject's courses, undergraduate first as in search, each group in code order. */
export function departmentCourses(
  courses: readonly Course[],
  subject: string,
): Course[] {
  return courses
    .filter((course) => course.subject === subject)
    .sort(
      (a, b) =>
        Number(a.level === "Graduate") - Number(b.level === "Graduate") ||
        byCode.compare(a.code, b.code),
    );
}
