import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ClassItem } from "@/components/schedule/scheduleItems";
import { weekBounds } from "./weekBounds";
import { YearWeek } from "./YearWeek";

const item = (code: string, start: number): ClassItem => ({
  key: `${code}-${start}`,
  courseCode: code,
  title: "",
  sectionId: code,
  sectionCode: "L01",
  instructors: [],
  slot: 1,
  locked: false,
  day: "Tue",
  start,
  end: start + 50,
  location: "",
});

describe("YearWeek", () => {
  it("reads each day's classes in time order, each once with its time", () => {
    const items = [
      item("CS 2303", 600),
      item("MA 1023", 720),
      item("CS 3013", 660),
    ];
    render(
      <YearWeek items={items} termName="C Term" bounds={weekBounds(items)} />,
    );
    const tuesday = within(
      screen.getByRole("group", { name: "C Term week" }),
    ).getByRole("list", { name: "Tuesday" });
    expect(
      within(tuesday)
        .getAllByRole("listitem")
        .map(
          (li) => li.querySelector(":scope > :not([aria-hidden])")?.textContent,
        ),
    ).toEqual([
      "CS 2303, 10:00 AM–10:50 AM",
      "CS 3013, 11:00 AM–11:50 AM",
      "MA 1023, 12:00 PM–12:50 PM",
    ]);
  });
});
