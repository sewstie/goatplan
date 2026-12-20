import { Disclosure } from "@/components/ui/Disclosure";
import { courseCount } from "./courseSummary";

type DepartmentListProps = {
  departments: { subject: string; count: number }[];
  onPick(subject: string): void;
  hidden: boolean;
};

/** "Browse by department": every subject code, a click lists all its courses. Stays mounted so it keeps open. */
export function DepartmentList({
  departments,
  onPick,
  hidden,
}: DepartmentListProps) {
  if (departments.length === 0) return null;
  return (
    <Disclosure
      summary="Browse by department"
      className={hidden ? "hidden" : "mb-16"}
    >
      <ul className="columns-2 gap-x-6">
        {departments.map(({ subject, count }) => (
          <li key={subject} className="break-inside-avoid pb-2">
            <button
              type="button"
              data-subject={subject}
              aria-label={`${subject}, ${courseCount(count)}`}
              onClick={() => onPick(subject)}
              className="flex min-h-28 w-full cursor-pointer items-center justify-between gap-6 rounded-row px-6 text-10 leading-14-5 hover:bg-surface-selected"
            >
              <span className="font-650">{subject}</span>
              <span className="text-9 text-ink-muted">{count}</span>
            </button>
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}
