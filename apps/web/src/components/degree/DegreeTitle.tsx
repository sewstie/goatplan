"use client";

import { ClockCounterClockwise, Plus } from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useDegreeUi } from "./degreeUi";
import { SHEETS } from "@/lib/degree/sheets";
import { MajorPicker } from "./MajorPicker";

export function DegreeTitle({
  selectedSheetId,
  showSheetControls = true,
}: {
  hasCourses: boolean;
  selectedSheetId: string | null;
  showSheetControls?: boolean;
}) {
  const open = useDegreeUi((state) => state.open);
  const sheet = SHEETS.find((item) => item.id === selectedSheetId);
  const beta = sheet?.status === "beta";

  return (
    <header className="degree-title flex flex-col gap-14 tablet:flex-row tablet:items-center tablet:justify-between tablet:gap-20">
      <div className="min-w-0">
        <h1 data-screen-heading tabIndex={-1} className="sr-only">
          My degree
        </h1>
        <div className="degree-major flex flex-wrap items-center gap-x-10 gap-y-4">
          <p className="text-12 leading-17 text-ink">
            <strong className="font-650">
              {sheet?.major ?? "Saved major unavailable"}
            </strong>{" "}
            {beta && (
              <Badge tone="accent" size="sm" className="ml-8 align-middle">
                Beta
              </Badge>
            )}
            <span className="ml-8 text-9 text-ink-soft">
              Class of {sheet?.classYear ?? 2030}
            </span>
          </p>
          <MajorPicker selected={selectedSheetId} />
        </div>
        {beta && (
          <p className="mt-4 text-9 leading-12 text-ink-soft">
            Check your progress against Workday before you rely on it.
          </p>
        )}
      </div>
      {showSheetControls && (
        <div className="flex items-center justify-between gap-10 tablet:justify-end">
          <Button
            variant="secondary"
            icon={<ClockCounterClockwise aria-hidden />}
            onClick={() => open({ kind: "history", tab: "history" })}
          >
            Course history
          </Button>
          <div className="flex items-center gap-10">
            {
              <Button
                icon={<Plus aria-hidden />}
                className="min-h-36 px-12"
                onClick={() => open({ kind: "history", tab: "search" })}
              >
                Add courses
              </Button>
            }
          </div>
        </div>
      )}
    </header>
  );
}
