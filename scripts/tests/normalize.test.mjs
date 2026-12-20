import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

it("prints the number of overlapping options dropped for each course", async () => {
  const sample = JSON.parse(
    await readFile(new URL("../../data/fixtures/sample-sections.json", import.meta.url), "utf8"),
  );
  const rows = sample.Report_Entry.filter((row) => row.Course_Title.startsWith("AE 2320"));
  const lecture = rows.find((row) => row.Instructional_Format === "Lecture");
  const lab = rows.find((row) => row.Course_Section.startsWith("AE 2320-CX01 - "));
  lab.Meeting_Patterns = lecture.Meeting_Patterns;
  lab.Section_Details = lecture.Section_Details;

  const dir = await mkdtemp(join(tmpdir(), "goatplan-normalize-"));
  try {
    const input = join(dir, "raw.json");
    const output = join(dir, "data");
    await writeFile(input, JSON.stringify({ ...sample, Report_Entry: rows }));
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("../normalize.mjs", import.meta.url)), input, output],
      { encoding: "utf8", env: { ...process.env, TODAY: "2027-01-13" } },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /2027-C AE 2320: dropped 1 overlapping option\b/);
    const file = JSON.parse(await readFile(join(output, "2027-C.json"), "utf8"));
    assert.deepEqual(file.courses[0].options, [
      ["AE 2320-CL01", "AE 2320-CX02"],
      ["AE 2320-CL01", "AE 2320-CX03"],
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("warns about an ended term with no saved file and no dates, and still writes the rest", async () => {
  const sample = JSON.parse(
    await readFile(new URL("../../data/fixtures/sample-sections.json", import.meta.url), "utf8"),
  );
  const rows = sample.Report_Entry.filter((row) => row.Offering_Period === "2027 Spring C Term");

  const dir = await mkdtemp(join(tmpdir(), "goatplan-normalize-"));
  try {
    await writeFile(join(dir, "raw.json"), JSON.stringify({ ...sample, Report_Entry: rows }));
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("../normalize.mjs", import.meta.url)), join(dir, "raw.json"), join(dir, "data")],
      { encoding: "utf8", env: { ...process.env, TODAY: "2026-12-19" } },
    );
    assert.equal(result.status, 0, result.stderr);
    const warnings = result.stdout.split("\n").filter((line) => line.startsWith("::warning::"));
    // A has dates, and D isn't posted yet rather than ended, so only B gets a warning.
    assert.deepEqual(warnings, [
      "::warning::2026-B missing: add its dates to TERM_DATES in scripts/lib/schedb.mjs",
    ]);
    assert.ok(JSON.parse(await readFile(join(dir, "data", "2027-C.json"), "utf8")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("keeps this year's ended terms and fills one WPI dropped from schedb", async () => {
  const sample = JSON.parse(
    await readFile(new URL("../../data/fixtures/sample-sections.json", import.meta.url), "utf8"),
  );
  const rows = sample.Report_Entry.filter((row) => row.Offering_Period !== "2026 Fall A Term");
  const period = (section, days, starts, ends, seats) =>
    `<period actual_waitlist="0" availableseats="1" days="${days}" ends="${ends}" max_waitlist="0" ` +
    `professor="Ye Lu" room="Unity Hall 400" seats="${seats}" section="${section}" starts="${starts}" type="Lecture"/>`;
  const schedb = (cSeats) => `<schedb><dept abbrev="AE" name="Aerospace">
<course course_desc="Orbits." max-credits="3.0" name="Introduction to Orbital Mechanics" number="2320">
${[["CX01", "2:00PM", "2:50PM"], ["CX02", "3:00PM", "3:50PM"], ["CX03", "4:00PM", "4:50PM"]]
  .map(([lab, starts, ends]) =>
    `<section number="CL01/${lab}" part-of-term="C Term">${period("CL01", "mon,tue,wed,thu,fri", "9:00AM", "9:50AM", cSeats)}` +
    `${period(lab, "thu", starts, ends, 40)}</section>`)
  .join("")}
<section number="A01" part-of-term="A Term">${period("A01", "mon,thu", "10:00AM", "11:50AM", 30)}</section>
</course></dept></schedb>`;

  const dir = await mkdtemp(join(tmpdir(), "goatplan-normalize-"));
  const run = () =>
    spawnSync(
      process.execPath,
      [fileURLToPath(new URL("../normalize.mjs", import.meta.url)), join(dir, "raw.json"), join(dir, "data")],
      { encoding: "utf8", env: { ...process.env, TODAY: "2026-12-19" } },
    );
  const read = async (name) => JSON.parse(await readFile(join(dir, "data", name), "utf8"));
  try {
    await writeFile(join(dir, "raw.json"), JSON.stringify({ ...sample, Report_Entry: rows }));

    // A schedb that isn't this year's (other C Term seats) fills nothing, and the run still works.
    await writeFile(join(dir, "new.schedb"), schedb(99));
    let result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /2026-A {2}missing: new\.schedb doesn't match/);
    assert.deepEqual((await read("index.json")).years, { 2026: ["B", "C"] });

    await writeFile(join(dir, "new.schedb"), schedb(120));
    result = run();
    assert.equal(result.status, 0, result.stderr);
    const index = await read("index.json");
    assert.deepEqual(
      index.terms.map(({ id }) => id),
      ["2027-C"],
    );
    assert.deepEqual(index.years, { 2026: ["A", "B", "C"] });
    assert.equal((await read("2026-B.json")).term.end, "2026-12-11");
    const a = await read("2026-A.json");
    assert.deepEqual(a.term, {
      id: "2026-A",
      name: "A Term",
      season: "Fall",
      year: 2026,
      start: "2026-08-20",
      end: "2026-10-09",
    });
    assert.deepEqual(a.courses[0].options, [["AE 2320-A01"]]);

    // Next day schedb is gone, and the saved A Term file stays as it is.
    await rm(join(dir, "new.schedb"));
    result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /2026-A {2}gone from WPI's file: kept the saved file/);
    assert.deepEqual(await read("2026-A.json"), a);
    assert.deepEqual((await read("index.json")).years, { 2026: ["A", "B", "C"] });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
