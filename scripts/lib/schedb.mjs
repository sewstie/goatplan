// Reads planner.wpi.edu/new.schedb, the backup for terms WPI's listing has already dropped.
// Each <section> there is one way to take the course, so it becomes one option, and each
// <period> is one meeting of a section in that option.

import { hasOverlap } from "./group-clusters.mjs";
import {
  cleanDescription,
  normalizeType,
  parseCourseSection,
  parseCredits,
  parseInstructors,
  parseLevel,
} from "./parse-fields.mjs";
import { mergeMeetings, parseTime } from "./parse-meetings.mjs";

// schedb has no dates. From WPI's 2026-27 academic calendar.
export const TERM_DATES = { "2026-A": { start: "2026-08-20", end: "2026-10-09" } };

const TAG = /<(dept|course|section|period)((?:\s+[\w-]+="[^"]*")*)\s*\/?>/g;
const DAYS = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const NOBODY = new Set(["N/A", "Not Assigned", "TBA"]);
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const attrs = (text) =>
  Object.fromEntries([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, cleanDescription(v)]));

function readOptions(xml) {
  const options = [];
  let dept;
  let course;
  for (const [, tag, body] of xml.matchAll(TAG)) {
    const a = attrs(body);
    if (tag === "dept") dept = a;
    else if (tag === "course") course = { ...a, code: `${dept.abbrev} ${a.number}`, subject: dept.abbrev };
    else if (tag === "section") options.push({ ...a, course, periods: [] });
    else options.at(-1)?.periods.push(a);
  }
  return options;
}

function meeting(period) {
  if (period.days === "?") return null;
  const listed = period.days.split(",");
  return {
    days: Object.entries(DAYS)
      .filter(([key]) => listed.includes(key))
      .map(([, day]) => day),
    start: parseTime(period.starts),
    end: parseTime(period.ends),
    location: period.room,
  };
}

// The sections of one option, or null for interest lists and cancelled rows.
function optionSections({ number, course, periods }) {
  if (/interest list|x cancel/i.test(number)) return null;
  const sections = new Map();
  for (const period of periods) {
    const parsed = parseCourseSection(`${course.code}-${period.section}`);
    if (!parsed || parsed.placeholder) return null;
    const id = `${course.code}-${parsed.code}`;
    if (!sections.has(id)) {
      const seats = Number(period.seats);
      const open = Number(period.availableseats);
      const waitlist = { taken: Number(period.actual_waitlist), capacity: Number(period.max_waitlist) };
      sections.set(id, {
        id,
        code: parsed.code,
        type: normalizeType(period.type),
        ...(parsed.title && parsed.title !== course.name ? { title: parsed.title } : {}),
        status: open > 0 ? "open" : waitlist.capacity > waitlist.taken ? "waitlist" : "closed",
        enrolled: Math.max(0, seats - open),
        capacity: seats,
        waitlist,
        instructors: parseInstructors(period.professor).filter((name) => !NOBODY.has(name)),
        delivery: /^online-a/i.test(period.room)
          ? "online-async"
          : /^online-s/i.test(period.room)
            ? "online-sync"
            : "in-person",
        meetings: [],
      });
    }
    const m = meeting(period);
    if (m) sections.get(id).meetings.push(m);
  }
  return [...sections.values()];
}

// Builds each of `terms` (with dates) in the term-file shape. A semester section goes into every
// term it lists, with the semester's dates.
export function schedbTerms(xml, terms) {
  const homes = new Map(terms.map((term) => [term.id.split("-")[1], { term, courses: new Map() }]));
  for (const option of readOptions(xml)) {
    const into = option["part-of-term"]
      .split(",")
      .map((part) => homes.get(part.trim().split(" ")[0]))
      .filter(Boolean);
    const sections = into.length > 0 ? optionSections(option) : null;
    if (!sections || sections.length === 0 || hasOverlap(sections)) continue;

    const { course } = option;
    const span = { start: into[0].term.start, end: into.at(-1).term.end };
    const ids = sections.map((s) => s.id).sort(compare);
    for (const { term, courses } of into) {
      if (!courses.has(course.code)) {
        courses.set(course.code, {
          code: course.code,
          subject: course.subject,
          title: course.name,
          credits: parseCredits(course["max-credits"]),
          level: parseLevel("", course.code),
          description: course.course_desc,
          sections: new Map(),
          options: new Map(),
        });
      }
      const entry = courses.get(course.code);
      const own = span.start !== term.start || span.end !== term.end;
      for (const { meetings, ...section } of sections) {
        if (entry.sections.has(section.id)) continue;
        entry.sections.set(section.id, {
          ...section,
          ...(own ? { dates: span } : {}),
          meetings: mergeMeetings(meetings),
        });
      }
      entry.options.set(ids.join("\n"), ids);
    }
  }

  return [...homes.values()].map(({ term, courses }) => ({
    term,
    courses: [...courses.values()]
      .map(({ sections, options, ...course }) => ({
        ...course,
        sections: [...sections.values()].sort((a, b) => compare(a.id, b.id)),
        options: [...options.values()].sort((a, b) => compare(a.join("\n"), b.join("\n"))),
      }))
      .sort((a, b) => compare(a.code, b.code)),
  }));
}
