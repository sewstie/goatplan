import { describe, expect, it } from "vitest";
import { courseTitle } from "./titles";

describe("courseTitle", () => {
  it("lowercases small words the catalog capitalizes", () => {
    expect(courseTitle("Introduction To Program Design")).toBe("Introduction to Program Design");
    expect(courseTitle("General Physics-Electricity And Magnetism")).toBe("General Physics-Electricity and Magnetism");
    expect(courseTitle("Topics In The History Of Science")).toBe("Topics in the History of Science");
    expect(courseTitle("Advanced Digital System Design With FPGAs")).toBe("Advanced Digital System Design with FPGAs");
  });

  it("keeps the first word, a word after a colon and initials as they are", () => {
    expect(courseTitle("The Meaning Of Life")).toBe("The Meaning of Life");
    expect(courseTitle("Foundations Of Computer Science: An Introduction")).toBe(
      "Foundations of Computer Science: An Introduction",
    );
    expect(courseTitle("INQ SEM: Collections of W A M")).toBe("INQ SEM: Collections of W A M");
  });

  it("changes nothing the second time", () => {
    const once = courseTitle("Matrices And Linear Algebra I");
    expect(courseTitle(once)).toBe(once);
  });
});
