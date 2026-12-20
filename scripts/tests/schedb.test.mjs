import assert from "node:assert/strict";
import { it } from "node:test";

import { schedbTerms } from "../lib/schedb.mjs";

const period = (section, type, days, starts, ends, extra = "") =>
  `<period actual_waitlist="0" availableseats="5" days="${days}" ends="${ends}" max_waitlist="0" ` +
  `professor="Kenji Kozai" room="Olin Hall 107 " seats="30" section="${section}" starts="${starts}" type="${type}" ${extra}/>`;

const XML = `<?xml version="1.0"?><schedb generated="7:40 PM Dec 19, 2026">
<dept abbrev="MA" name="Mathematical Sciences">
<course course_desc=" Cat. IAn intro &amp; more. " max-credits="3.0" min-credits="3.0" name="Calculus I" number="1021">
<section number="AL02/AD02/AX01" part-of-term="A Term" availableseats="0" seats="30">
${period("AL02", "Lecture", "mon,tue,thu,fri", "8:00AM", "8:50AM")}
${period("AD02", "Discussion", "mon", "9:00AM", "9:50AM", 'availableseats="-2"')}
${period("AX01", "Lab", "wed", "8:00AM", "8:50AM", 'professor="Not Assigned"')}
</section>
<section number="AL02/AD02/AX02" part-of-term="A Term">
${period("AL02", "Lecture", "mon,tue,thu,fri", "8:00AM", "8:50AM")}
${period("AD02", "Discussion", "mon", "9:00AM", "9:50AM", 'availableseats="-2"')}
${period("AX02", "Lab", "mon", "8:30AM", "9:20AM")}
</section>
<section number="Interest List-A Term" part-of-term="A Term">${period("Interest List-A Term", "Lecture", "?", "12:00PM", "12:00PM")}</section>
<section number="CL01/X cancel 8.19.26" part-of-term="C Term">${period("CL01", "Lecture", "mon", "8:00AM", "8:50AM")}</section>
</course>
<course course_desc="" max-credits="0.0" min-credits="0.0" name="Ensemble" number="1000">
<section number="F01 - ST: Choir" part-of-term="A Term, B Term">${period("F01 - ST: Choir", "Lecture", "?", "12:00PM", "12:00PM", 'room="Online-asynchronous "')}</section>
</course>
</dept></schedb>`;

const A = { id: "2026-A", name: "A Term", season: "Fall", year: 2026, start: "2026-08-20", end: "2026-10-09" };
const B = { id: "2026-B", name: "B Term", season: "Fall", year: 2026, start: "2026-10-19", end: "2026-12-11" };

it("turns each schedb section into one option of real sections", () => {
  const [a] = schedbTerms(XML, [A, B]);
  assert.equal(a.term, A);
  const calc = a.courses.find((c) => c.code === "MA 1021");
  assert.deepEqual(
    { ...calc, sections: undefined },
    {
      code: "MA 1021",
      subject: "MA",
      title: "Calculus I",
      credits: 3,
      level: "Undergraduate",
      description: "Cat. I An intro & more.",
      sections: undefined,
      options: [["MA 1021-AD02", "MA 1021-AL02", "MA 1021-AX01"]],
    },
  );
  // AX02 overlaps the lecture on Monday, so its option is left out, and with it AX02.
  assert.deepEqual(
    calc.sections.map((s) => s.id),
    ["MA 1021-AD02", "MA 1021-AL02", "MA 1021-AX01"],
  );
  assert.deepEqual(calc.sections[0], {
    id: "MA 1021-AD02",
    code: "AD02",
    type: "discussion",
    status: "closed",
    enrolled: 32,
    capacity: 30,
    waitlist: { taken: 0, capacity: 0 },
    instructors: ["Kenji Kozai"],
    delivery: "in-person",
    meetings: [{ days: ["Mon"], start: 540, end: 590, location: "Olin Hall 107" }],
  });
  assert.deepEqual(calc.sections[1].meetings[0].days, ["Mon", "Tue", "Thu", "Fri"]);
  assert.deepEqual(calc.sections[2].instructors, []);
});

it("puts a semester section into both terms with the semester's dates", () => {
  const [a, b] = schedbTerms(XML, [A, B]);
  for (const term of [a, b]) {
    const [choir] = term.courses.find((c) => c.code === "MA 1000").sections;
    assert.deepEqual(choir, {
      id: "MA 1000-F01",
      code: "F01",
      type: "lecture",
      title: "ST: Choir",
      status: "open",
      enrolled: 25,
      capacity: 30,
      waitlist: { taken: 0, capacity: 0 },
      instructors: ["Kenji Kozai"],
      delivery: "online-async",
      dates: { start: "2026-08-20", end: "2026-12-11" },
      meetings: [],
    });
  }
});

it("leaves out interest lists, cancelled sections and terms it wasn't asked for", () => {
  const terms = schedbTerms(XML, [A]);
  assert.deepEqual(
    terms.map(({ term }) => term.id),
    ["2026-A"],
  );
  const ids = terms[0].courses.flatMap((c) => c.sections.map((s) => s.id));
  assert.ok(!ids.some((id) => /Interest|CL01/.test(id)), ids.join(", "));
});
