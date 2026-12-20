import { describe, expect, it } from "vitest";
import { sharedBounds, weekBounds } from "./weekBounds";

describe("weekBounds", () => {
  it("keeps 8 AM to 5 PM on weekdays when every class fits", () => {
    expect(weekBounds([{ day: "Tue", start: 600, end: 650 }])).toEqual({
      start: 480,
      end: 1020,
      days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    });
  });

  it("grows to a late class and adds only the weekend day that has one", () => {
    expect(
      weekBounds([
        { day: "Mon", start: 1080, end: 1230 },
        { day: "Sat", start: 600, end: 700 },
      ]),
    ).toEqual({
      start: 480,
      end: 1260,
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    });
  });
});

describe("sharedBounds", () => {
  it("covers every week's hours and days", () => {
    const c = weekBounds([{ day: "Sun", start: 420, end: 470 }]);
    const d = weekBounds([{ day: "Mon", start: 1080, end: 1230 }]);
    expect(sharedBounds([c, d])).toEqual({
      start: 420,
      end: 1260,
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sun"],
    });
  });

  it("has nothing to share without weeks", () => {
    expect(sharedBounds([])).toBeNull();
  });
});
