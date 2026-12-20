import { cx } from "@/components/ui/cx";
import type { TermPill, TermPillState } from "./coursePills";

const STATE_TEXT: Record<TermPillState, string> = {
  open: "seats open",
  full: "full",
  none: "not offered",
  loading: "loading",
  unknown: "availability unknown",
};

const STATE_CLASSES: Record<TermPillState, string> = {
  open: "bg-success-soft text-success",
  full: "bg-warning-soft text-warning",
  none: "border border-dashed border-line text-ink-muted",
  loading: "bg-neutral-soft text-neutral-ink",
  unknown: "bg-neutral-soft text-neutral-ink",
};

type TermPillsProps = {
  code: string;
  pills: TermPill[];
  /** What a click does: open that term in the planner, or move the course there. */
  action: "switch" | "move";
  disabled?: boolean;
  onPick(termId: string): void;
  className?: string;
  /** Makes the first pickable pill a stop for the search results' arrow keys. */
  arrowStop?: boolean;
};

/** A, B, C and D for one course, colored by seats. Ended terms are dimmed and can't be picked. */
export function TermPills({
  code,
  pills,
  action,
  disabled = false,
  onPick,
  className,
  arrowStop = false,
}: TermPillsProps) {
  if (pills.length === 0) return null;
  const usable = (pill: TermPill) =>
    !disabled &&
    !pill.ended &&
    !pill.current &&
    (pill.state === "open" || pill.state === "full");
  const stop = arrowStop ? pills.find(usable) : undefined;
  return (
    <div
      role="group"
      aria-label={`Terms for ${code}`}
      className={cx("flex gap-3", className)}
    >
      {pills.map((pill) => {
        const pickable = usable(pill);
        const offered = pill.state === "open" || pill.state === "full";
        const status = [
          pill.ended && offered ? "offered" : STATE_TEXT[pill.state],
          pill.ended && "ended",
          pill.current && "shown now",
        ]
          .filter(Boolean)
          .join(", ");
        const verb = action === "move" ? `Move ${code} to` : "Switch to";
        return (
          <button
            key={pill.id}
            type="button"
            aria-label={`${pickable ? `${verb} ` : ""}${pill.name}: ${status}`}
            aria-disabled={!pickable || undefined}
            data-result-action={pill === stop || undefined}
            aria-current={pill.current || undefined}
            onClick={() => pickable && onPick(pill.id)}
            className={cx(
              "flex h-16 min-w-16 items-center justify-center rounded-badge px-4 text-8 leading-11-2 font-650",
              STATE_CLASSES[pill.state],
              pill.ended && "opacity-50",
              pill.current && "ring-1 ring-accent",
              pickable
                ? "cursor-pointer hover:brightness-95"
                : "cursor-default",
            )}
          >
            {pill.state === "unknown" ? "?" : pill.letter}
          </button>
        );
      })}
    </div>
  );
}
