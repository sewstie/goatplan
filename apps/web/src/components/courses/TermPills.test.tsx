import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TermPill } from "./coursePills";
import { TermPills } from "./TermPills";

const pill = (letter: string, state: TermPill["state"], ended: boolean) => ({
  id: `2027-${letter}`,
  letter,
  name: `${letter} Term 2027`,
  state,
  ended,
  current: false,
});

describe("TermPills", () => {
  it("says offered for ended terms instead of their seats", () => {
    render(
      <TermPills
        code="CS 2102"
        action="switch"
        onPick={() => {}}
        pills={[
          pill("A", "open", true),
          pill("B", "full", true),
          pill("C", "none", true),
          pill("D", "open", false),
        ]}
      />,
    );
    expect(
      screen.getAllByRole("button").map((b) => b.getAttribute("aria-label")),
    ).toEqual([
      "A Term 2027: offered, ended",
      "B Term 2027: offered, ended",
      "C Term 2027: not offered, ended",
      "Switch to D Term 2027: seats open",
    ]);
  });
});
