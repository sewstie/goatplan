import { describe, expect, it } from "vitest";
import { termSummary } from "@/lib/store/testing/fixtures";
import { yearTerms } from "./yearTerms";

const ids = ["2026-B", "2027-C", "2027-D"];
const open = ids.map((id) => termSummary(id));

describe("yearTerms", () => {
  it("gives A to D of the year, with A ended once its file is gone", () => {
    const year = yearTerms(open, "2027-C");
    expect(year.map((term) => [term.id, term.name, term.year])).toEqual([
      ["2026-A", "A Term", 2026],
      ["2026-B", "B Term", 2026],
      ["2027-C", "C Term", 2027],
      ["2027-D", "D Term", 2027],
    ]);
    expect(year[0]).toMatchObject({ summary: null, ended: true });
    expect(year.slice(1).map((term) => term.summary?.id)).toEqual(ids);
  });

  it("finds the same year from a fall term", () => {
    expect(yearTerms(open, "2026-B").map((term) => term.id)).toEqual(
      yearTerms(open, "2027-D").map((term) => term.id),
    );
  });

  it("tells terms WPI hasn't posted from ended ones", () => {
    const next = ["2027-D", "2027-A", "2027-B"].map((id) => termSummary(id));
    const year = yearTerms(next, "2027-A");
    expect(year.map((term) => term.id)).toEqual([
      "2027-A",
      "2027-B",
      "2028-C",
      "2028-D",
    ]);
    expect(year[2]).toMatchObject({ summary: null, ended: false });
  });

  it("gives nothing for an id that isn't a term", () => {
    expect(yearTerms(open, "next")).toEqual([]);
  });
});
