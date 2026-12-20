import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resetPlanner,
  setPlanner,
  term,
} from "@/components/schedule/testing/plannerFixtures";
import { CourseSearchPanel } from "./CourseSearchPanel";
import { cs2102 } from "./testing/courses";

const dTerm = {
  ...term,
  term: { ...term.term, id: "2027-D", name: "D Term" },
  courses: [term.courses[0], cs2102],
};

vi.mock("@/lib/data/load", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/data/load")>()),
  loadTermIndex: vi.fn(async () => ({ terms: [], years: {} })),
  loadTerm: vi.fn(async (id: string) => (id === "2027-D" ? dTerm : term)),
}));

afterEach(resetPlanner);

const summary = (id: string, name: string) => ({
  ...term.term,
  id,
  name,
  status: "upcoming" as const,
  courses: 3,
  sections: 6,
  generatedAt: term.generatedAt,
});

function renderPanel() {
  setPlanner({
    terms: [summary("2027-C", "C Term"), summary("2027-D", "D Term")],
    termId: "2027-C",
    term,
    courses: [],
    response: null,
  });
  render(<CourseSearchPanel />);
  return userEvent.setup();
}

const searchBox = () =>
  screen.getByRole("searchbox", { name: "Search courses" });

describe("searching the whole year", () => {
  it("keeps courses from other terms, greyed out with where they run and no Add", async () => {
    const user = renderPanel();
    await user.type(searchBox(), "CS 2102");
    expect(screen.queryByRole("heading", { name: "CS 2102" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Whole year" }));
    const card = (
      await screen.findByRole("heading", { name: "CS 2102" })
    ).closest("li")!;
    expect(within(card).getByText("Runs in D.")).toBeVisible();
    expect(within(card).queryByRole("button", { name: /Add/ })).toBeNull();

    // Arrow keys reach a greyed card through the term it runs in.
    await user.click(searchBox());
    await user.keyboard("{ArrowDown}");
    expect(
      within(card).getByRole("button", { name: /^Switch to D Term/ }),
    ).toHaveFocus();
  });
});
