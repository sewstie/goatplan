import { fitRange, type TimeRange } from "@/components/schedule/timeRange";
import { WEEK } from "@/lib/data/days";
import type { Day } from "@/lib/data/types";

export interface WeekBounds extends TimeRange {
  days: Day[];
}

/** The hours a week of classes needs, and its days: Monday to Friday, plus a weekend day only when something meets then. */
export function weekBounds(
  items: readonly (TimeRange & { day: Day })[],
): WeekBounds {
  const { start, end } = fitRange(items);
  const days = WEEK.filter(
    (day, index) => index < 5 || items.some((item) => item.day === day),
  );
  return { start, end, days };
}

/** One scale for several weeks side by side, so a time sits at the same height in each. */
export function sharedBounds(all: readonly WeekBounds[]): WeekBounds | null {
  if (all.length === 0) return null;
  return {
    start: Math.min(...all.map((bounds) => bounds.start)),
    end: Math.max(...all.map((bounds) => bounds.end)),
    days: WEEK.filter((day) => all.some((bounds) => bounds.days.includes(day))),
  };
}
