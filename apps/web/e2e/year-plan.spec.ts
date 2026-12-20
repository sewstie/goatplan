import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";

const draft = (courses: string[]) =>
  JSON.stringify({
    version: 1,
    courses,
    locks: {},
    professorByCourse: {},
    preferences: { startsAfter: 0, blocked: [], onlyOpen: false },
    sortPreset: "bestOverall",
    alternatives: {},
  });

async function seed(page: Page, history?: object) {
  await page.addInitScript(
    ([c, d, h]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("goatplan:tutorial:v1", "completed");
      localStorage.setItem("goatplan:term:v1", "2027-C");
      localStorage.setItem("goatplan:draft:v1:2027-C", c);
      localStorage.setItem("goatplan:draft:v1:2027-D", d);
      if (h) localStorage.setItem("goatplan:history:v1", h);
    },
    [
      draft(["MA 1022", "PH 1120"]),
      draft(["CS 2102"]),
      history ? JSON.stringify(history) : "",
    ],
  );
}

const term = (page: Page, name: string) => page.getByRole("region", { name });
const termField = (scope: Page | ReturnType<Page["getByRole"]>, code: string) =>
  scope.getByRole("combobox", { name: `Term for ${code}` });
const storedCourses = (page: Page, termId: string) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}").courses,
    `goatplan:draft:v1:${termId}`,
  );

for (const width of [1440, 834]) {
  test(`Year plan moves courses between terms at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page);
    await page.goto("/year");

    await expect(page.getByRole("link", { name: "Year plan" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(term(page, "A Term · 2026")).toContainText(
      "This term has ended.",
    );
    await expect(
      page.getByText("Pick your major in My degree to see suggested courses."),
    ).toBeVisible();
    const c = term(page, "C Term · 2027");
    const d = term(page, "D Term · 2027");
    await expect(c).toContainText(/2 courses · [\d,]+ schedules? fits?/);
    await expect(d).toContainText(/1 course · [\d,]+ schedules? fits?/);

    // Only the terms that list the course are offered.
    await termField(d, "CS 2102").click();
    await expect(
      page
        .getByRole("listbox", { name: "Term for CS 2102" })
        .getByRole("option"),
    ).toHaveText(["B Term", "D Term"]);
    await page.keyboard.press("Escape");

    // Arrow keys only move through the list; nothing moves until a term is picked.
    await termField(c, "MA 1022").focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(c).toContainText("MA 1022");

    await termField(c, "PH 1120").click();
    await page.getByRole("option", { name: "D Term" }).click();
    await expect(termField(d, "PH 1120")).toBeFocused();
    await expect(c).not.toContainText("PH 1120");
    await expect(c).toContainText(/1 course · [\d,]+ schedules? fits?/);
    await expect(d).toContainText(/2 courses · [\d,]+ schedules? fits?/);
    expect(await storedCourses(page, "2027-D")).toEqual(["CS 2102", "PH 1120"]);
    expect(await storedCourses(page, "2027-C")).toEqual(["MA 1022"]);
    await page.screenshot({ path: `e2e/screenshots/year-plan-${width}.png` });

    await term(page, "B Term · 2026")
      .getByRole("button", { name: "Add courses to B Term" })
      .click();
    await expect(
      page.getByRole("searchbox", { name: "Search courses" }),
    ).toBeFocused();
    await expect(page.locator("[data-planner-term]").first()).toHaveAttribute(
      "data-planner-term",
      "2026-B",
    );

    await d.getByRole("link", { name: "See schedule for D Term" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("[data-planner-term]").first()).toHaveAttribute(
      "data-planner-term",
      "2027-D",
    );
    await expect(
      page.getByRole("complementary", { name: "Term and courses" }),
    ).toContainText("PH 1120");
  });
}

for (const width of [1440, 834]) {
  test(`Year plan suggests courses for your degree at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, {
      version: 1,
      manual: [],
      courses: [],
      sheetId: "cs-2030",
    });
    await page.goto("/year");

    const d = term(page, "D Term · 2027");
    const suggestions = d.getByRole("list", {
      name: "Suggested for your degree",
    });
    const add = suggestions
      .getByRole("button", { name: /^Add .+ to D Term$/ })
      .first();
    await expect(add).toBeVisible({ timeout: 30_000 });
    await expect(suggestions).toContainText("Counts toward:");
    await page.screenshot({
      path: `e2e/screenshots/year-plan-suggestions-${width}.png`,
    });

    const code = (await add.getAttribute("aria-label"))!.replace(
      /^Add (.+) to D Term$/,
      "$1",
    );
    await add.click();
    await expect(termField(d, code)).toBeFocused();
    expect(await storedCourses(page, "2027-D")).toEqual(["CS 2102", code]);
    await expect(
      d.getByRole("button", { name: `Add ${code} to D Term` }),
    ).toHaveCount(0);
  });
}

for (const width of [1440, 834]) {
  test(`Year plan greys out an ended term's courses and draws each term's week at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(
      (a) => {
        if (sessionStorage.getItem("seeded-a")) return;
        sessionStorage.setItem("seeded-a", "1");
        localStorage.setItem("goatplan:draft:v1:2026-A", a);
      },
      draft(["CS 1101"]),
    );
    await seed(page);
    await page.goto("/year");

    const a = term(page, "A Term · 2026");
    await expect(a).toContainText("Ended");
    await expect(a).toContainText("CS 1101");
    await expect(a).not.toContainText("This term has ended.");
    await expect(termField(a, "CS 1101")).toHaveCount(0);
    await expect(a.getByRole("button")).toHaveCount(0);

    await page.getByRole("button", { name: "Weeks" }).click();
    const c = term(page, "C Term · 2027");
    const week = c.getByRole("group", { name: "C Term week" });
    await expect(week).toContainText("MA 1022");
    await expect(week).toContainText("PH 1120");
    await expect(termField(c, "MA 1022")).toHaveCount(0);
    await page.screenshot({
      path: `e2e/screenshots/year-plan-weeks-${width}.png`,
    });

    await page.getByRole("button", { name: "List" }).click();
    await expect(termField(c, "MA 1022")).toBeVisible();
  });
}

test("the planner's top bar keeps the Year plan tab clear of the schedule browser at 768px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await seed(page);
  await page.goto("/");
  const browser = page.getByRole("region", { name: "Schedule browser" });
  await expect(browser).toContainText(/Schedule 1 of/);
  const nav = (await page
    .getByRole("navigation", { name: "Main" })
    .boundingBox())!;
  const center = (await browser.boundingBox())!;
  expect(nav.x + nav.width).toBeLessThanOrEqual(center.x);
  await expect(page.getByRole("link", { name: "Year plan" })).toHaveText(
    "Year",
    { useInnerText: true },
  );
});
