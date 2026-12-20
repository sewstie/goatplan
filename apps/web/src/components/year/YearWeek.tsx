import type { ClassItem } from "@/components/schedule/scheduleItems";
import { hourMarks, percentOf } from "@/components/schedule/timeRange";
import { COURSE_COLORS } from "@/components/ui/courseColors";
import { cx } from "@/components/ui/cx";
import { DAY_NAMES } from "@/lib/data/days";
import { formatTimeRange } from "@/lib/data/time";
import type { WeekBounds } from "./weekBounds";

// 20px an hour keeps a 50-minute class tall enough for one 12px line.
const MINUTES_PER_PX = 3;

const COLUMNS: Record<number, string> = {
  5: "grid-cols-5",
  6: "grid-cols-6",
  7: "grid-cols-7",
};

/** "8", "12", "4": the planner calendar's hour labels, short enough for a quarter-width week. */
const hourLabel = (minute: number) => String(((minute / 60 + 11) % 12) + 1);

/** One term's week, small enough for four side by side, drawn like the planner's calendar. Each day is a list of its classes. */
export function YearWeek({
  items,
  termName,
  bounds,
}: {
  items: readonly ClassItem[];
  termName: string;
  bounds: WeekBounds;
}) {
  const { days } = bounds;
  const hours = hourMarks(bounds).filter((minute) => minute % 60 === 0);
  const inside = (minute: number) =>
    minute > bounds.start && minute < bounds.end;
  const top = (minute: number) => `${percentOf(bounds, minute)}%`;

  return (
    <div
      role="group"
      aria-label={`${termName} week`}
      className="flex flex-col gap-3"
    >
      <div aria-hidden className="flex">
        <span className="w-16 shrink-0" />
        <div className={cx("grid flex-1", COLUMNS[days.length])}>
          {days.map((day) => (
            <span
              key={day}
              className="text-center text-8 leading-11-2 font-600 text-ink-muted"
            >
              {day}
            </span>
          ))}
        </div>
      </div>
      <div className="flex">
        <div aria-hidden className="relative w-16 shrink-0">
          {hours
            .filter((minute) => (minute / 60) % 2 === 0)
            .map((minute) => (
              <span
                key={minute}
                className="absolute right-4 -translate-y-1/2 text-6-5 leading-none text-ink-muted tabular-nums"
                style={{ top: top(minute) }}
              >
                {hourLabel(minute)}
              </span>
            ))}
        </div>
        <div
          className="relative flex-1 overflow-hidden rounded-row border border-line bg-surface"
          style={{ height: (bounds.end - bounds.start) / MINUTES_PER_PX }}
        >
          {hours.filter(inside).map((minute) => (
            <div
              key={minute}
              aria-hidden
              className="absolute inset-x-0 border-t border-line"
              style={{ top: top(minute) }}
            />
          ))}
          <div className={cx("absolute inset-0 grid", COLUMNS[days.length])}>
            {days.map((day) => (
              <ul
                key={day}
                aria-label={DAY_NAMES[day]}
                className="relative border-line not-first:border-l"
              >
                {items
                  .filter((item) => item.day === day)
                  .sort((a, b) => a.start - b.start)
                  .map((item) => (
                    <li
                      key={item.key}
                      className={cx(
                        "absolute inset-x-1 overflow-hidden rounded-block border text-6-5 leading-none font-650 whitespace-nowrap",
                        COURSE_COLORS[item.slot].block,
                      )}
                      style={{
                        top: top(item.start),
                        height: `${percentOf(bounds, item.end) - percentOf(bounds, item.start)}%`,
                      }}
                    >
                      {/* A full code doesn't fit a seventh of a card at 12px; the number and color do. */}
                      <span
                        aria-hidden
                        title={`${item.courseCode}, ${formatTimeRange(item.start, item.end)}`}
                        className="absolute inset-0 px-1 pt-2 text-center tracking-tight tabular-nums"
                      >
                        {item.courseCode.split(" ").at(-1)}
                      </span>
                      <span className="sr-only">
                        {item.courseCode},{" "}
                        {formatTimeRange(item.start, item.end)}
                      </span>
                    </li>
                  ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
