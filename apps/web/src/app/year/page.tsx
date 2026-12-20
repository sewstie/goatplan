import type { Metadata } from "next";
import { CourseSearchPanel } from "@/components/courses/CourseSearchPanel";
import { TermPicker } from "@/components/courses/TermPicker";
import { AppShell } from "@/components/shell/AppShell";
import { PlannerBootstrap } from "@/components/shell/PlannerBootstrap";
import { PlannerToast } from "@/components/shell/PlannerToast";
import { SeatStatus } from "@/components/shell/SeatStatus";
import { Sidebar } from "@/components/shell/Sidebar";
import { ThemeButton } from "@/components/shell/ThemeButton";
import { WorkspaceHeader } from "@/components/shell/WorkspaceHeader";
import { YearPlan } from "@/components/year/YearPlan";

export const metadata: Metadata = {
  title: "Year plan · GoatPlan",
};

export default function YearPage() {
  return (
    <>
      <AppShell
        barAppearance={<ThemeButton />}
        sidebar={
          <Sidebar footer={<SeatStatus className="pb-6" />}>
            <TermPicker />
            <CourseSearchPanel />
          </Sidebar>
        }
        header={
          <WorkspaceHeader
            title="Year plan"
            subtitle="Choose a term for each course. Every term gets its own weekly schedule."
          />
        }
        scheduleLabel="Year plan"
        schedule={<YearPlan />}
      />
      <PlannerToast />
      <PlannerBootstrap />
    </>
  );
}
