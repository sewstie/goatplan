import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DegreeTitle } from "./DegreeTitle";

vi.mock("@/lib/degree/sheets", async (original) => {
  const sheets = await original<typeof import("@/lib/degree/sheets")>();
  const cs = sheets.SHEETS[0];
  return {
    ...sheets,
    SHEETS: [
      { ...cs, id: "beta-sheet", status: "beta" },
      { ...cs, id: "checked-sheet", status: "checked" },
    ],
  };
});

const warning = "Check your progress against Workday before you rely on it.";

describe("DegreeTitle", () => {
  it("marks a beta sheet and asks to check against Workday", () => {
    render(<DegreeTitle hasCourses={false} selectedSheetId="beta-sheet" />);
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByText(warning)).toBeInTheDocument();
  });

  it("shows neither for a checked sheet", () => {
    render(<DegreeTitle hasCourses={false} selectedSheetId="checked-sheet" />);
    expect(screen.getByText("Computer Science")).toBeInTheDocument();
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
  });
});
