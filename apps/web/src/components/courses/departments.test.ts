import { describe, expect, it } from "vitest";
import { departmentCourses, departments } from "./departments";
import { ae2210, ae2320, cs2102, cs3013, cs502 } from "./testing/courses";

describe("departments", () => {
  it("counts each subject's courses, A to Z", () => {
    expect(departments([cs3013, ae2320, cs2102, ae2210])).toEqual([
      { subject: "AE", count: 2 },
      { subject: "CS", count: 2 },
    ]);
  });
});

describe("departmentCourses", () => {
  it("keeps one subject's courses, undergraduate first, in number order", () => {
    expect(
      departmentCourses(
        [cs3013, ae2320, cs502, { ...cs3013, code: "CS 411X" }, cs2102],
        "CS",
      ).map((course) => course.code),
    ).toEqual(["CS 2102", "CS 3013", "CS 411X", "CS 502"]);
  });
});
