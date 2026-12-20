import { LockSimple, X } from "@phosphor-icons/react/ssr";
import { IconButton } from "@/components/ui/IconButton";
import { cx } from "@/components/ui/cx";
import { useShowPhoneScreen } from "@/components/phone/phoneScreen";
import type { TermPill } from "./coursePills";
import { TermPills } from "./TermPills";

type CourseRowProps = {
  code: string;
  title: string;
  swatch: string;
  locked: boolean;
  selected: boolean;
  onSelect(fromKeyboard: boolean): void;
  onRemove(): void;
  /** A to D of the year. A click moves the course to that term. */
  pills?: TermPill[];
  canMove?: boolean;
  onMove?(termId: string): void;
};

/** A planned course in "Your courses" (div.app-3.md). The remove button shows on hover and keyboard focus. */
export function CourseRow({
  code,
  title,
  swatch,
  locked,
  selected,
  onSelect,
  onRemove,
  pills,
  canMove = false,
  onMove,
}: CourseRowProps) {
  const showPhoneScreen = useShowPhoneScreen();
  return (
    <li
      className={cx(
        "group relative rounded-card",
        selected ? "bg-surface-selected" : "hover:bg-surface-subtle",
      )}
    >
      <button
        type="button"
        aria-current={selected || undefined}
        onClick={(event) => {
          onSelect(event.detail === 0);
          showPhoneScreen("course");
        }}
        data-course-row={code}
        className="flex w-full cursor-pointer gap-9 rounded-card border border-transparent px-10 py-12 text-left"
      >
        <span
          aria-hidden
          className={cx("mt-5 size-8 shrink-0 rounded-swatch", swatch)}
        />
        <span className="flex min-w-0 flex-col gap-3">
          <span className="flex items-center gap-4 text-11 leading-15-95 font-700">
            {code}
            {locked && (
              <>
                <LockSimple aria-hidden className="size-11 shrink-0" />
                <span className="sr-only">, has a locked section</span>
              </>
            )}
          </span>
          <span className="text-10 leading-16">{title}</span>
        </span>
      </button>
      {pills && onMove && (
        <TermPills
          code={code}
          pills={pills}
          action="move"
          disabled={!canMove}
          onPick={onMove}
          className="-mt-6 pb-12 pl-27"
        />
      )}
      <span className="absolute top-15 right-10 flex opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
        <IconButton
          variant="ghost"
          label={`Remove ${code}`}
          icon={<X aria-hidden />}
          onClick={onRemove}
          /*
            The ghost icon is 10px. On a phone grow its ::after hit area to a ~44px touch target
            (10 + 2*17 = 44); the tablet override brings it back to the compact desktop size. Coarse
            pointers on any width also get the large target.
          */
          className="text-ink-muted after:-inset-17 tablet:after:-inset-7 pointer-coarse:after:-inset-17"
        />
      </span>
    </li>
  );
}
