import { cx } from "@/components/ui/cx";
import { Listbox, type ListboxOption } from "@/components/ui/Listbox";

/** The id of a course's term field, so focus can follow the course to its new term. */
export const yearCourseId = (termId: string, code: string) =>
  `year-${termId}-${code.replaceAll(" ", "-")}`;

type YearCourseRowProps = {
  code: string;
  title: string;
  swatch: string;
  termId: string;
  /** The terms that list this course, its own included. */
  terms: ListboxOption[];
  disabled: boolean;
  /** In a term that has ended: greyed out, with no term field. */
  ended?: boolean;
  onMove(termId: string): void;
};

export function YearCourseRow({
  code,
  title,
  swatch,
  termId,
  terms,
  disabled,
  ended = false,
  onMove,
}: YearCourseRowProps) {
  return (
    <li
      className={cx(
        "flex flex-col gap-3 rounded-card px-10 py-9",
        ended ? "bg-surface text-ink-muted" : "bg-surface-subtle",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-9 gap-y-3">
        <span
          aria-hidden
          className={cx(
            "size-8 shrink-0 rounded-swatch",
            ended ? "bg-line-strong" : swatch,
          )}
        />
        <span className="text-11 leading-15-95 font-700 whitespace-nowrap">
          {code}
        </span>
        {!ended && (
          <Listbox
            id={yearCourseId(termId, code)}
            label={`Term for ${code}`}
            variant="link"
            options={terms}
            value={termId}
            disabled={disabled}
            onChange={(to) => {
              if (to !== termId) onMove(to);
            }}
            className="ml-auto"
          />
        )}
      </div>
      {title && <span className="pl-17 text-10 leading-16">{title}</span>}
    </li>
  );
}
