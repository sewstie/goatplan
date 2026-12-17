# Current project checks

This page describes the implemented project and the checks used before shipping.
It replaces the November 1, 2026 launch snapshot. Results from older feature
snapshots live in the source reports and historical validation records; they
must not be treated as a current full-suite pass.

## Implemented scope

| Area            | Current behavior                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Planner         | Published-term search, six sort presets, professor choices, locks, blocked times and schedule browsing |
| Diagnosis       | Engine explanations and tested fixes, plus frontend searches for another lecture professor             |
| Live seats      | Server cache, visible-tab refresh, daily fallback, freshness and Retry                                 |
| Plans           | Browser-local saving, editable copies and registration snapshots                                       |
| Sharing         | Schedule payload in the URL fragment; explicit save/edit actions                                       |
| Calendar        | `.ics` downloads using term dates and calendar exceptions                                              |
| My degree       | Direct navigation; five Class of 2030 sheets, history, pins, confirmations and Plan ahead              |
| Field choices   | Requirement-specific catalog courses across terms, with usual offering letters                         |
| Recommendations | CS next-term previews check published seats and timetable fit before applying                          |
| Maps            | Enabled for CS, RBE, ME, ECE and Data Science                                                          |
| Theme           | Light/Dark across routes, with Light print output                                                      |

Individual Suggestions remains disabled by `SUGGESTIONS_ON = false`. This does
not disable field lists, candidate badges or CS next-term previews. The Workday
seat reminder and the recommendation panel's Still open/How this works sections
were intentionally removed.

## Verification commands

Run these for the checkout being shipped, after finishing code changes:

```bash
npm run lint
npm run test
npm run build
npm run test:e2e
npm run data:test
```

For engine maintenance also run native tests, a matching-version WASM rebuild,
the native/WASM smoke comparison and a generated-asset diff. The pinned toolchain
and macOS notes are in [development](development.md).

Review desktop, tablet and phone captures and keyboard focus. A subset of E2E,
a source report, or fixture validation cannot substitute for a full E2E result.
Port-binding, font-fetch and browser-launch restrictions are infrastructure
failures; record them explicitly when they block verification.

Seat tests cover both success and fallback without expecting the removed notice.
Phone menu tests keep their focus assertion: closing or removing a dialog must
close the menu and return focus to More actions. The direct return target and
unit regressions are described in [architecture](frontend-architecture.md).

## Academic verification

All five registry entries are beta and have no recorded student verification.
They are selectable in the app, which shows a Beta badge and asks students to
check their progress against Workday. Marking a sheet checked removes both, and
requires an actual student comparison with Workday and metadata passing schema
validation.

The worked histories establish the app's interpretation of source documents.
They do not establish that WPI accepts a student's substitutions, thematic HUA
choices, residency, project credit, engineering design distribution or total
credit. Those checks remain visible for explicit review. A non-CS social course
supports the CS social check without creating CS units or duplicating its credit.

WPE requires recorded activity or explicit confirmation. A project block reserves
a planning term but does not confirm the corresponding requirement. Graduate
equivalence and approved substitutions remain separate from ordinary matching.

## External checks

Record real evidence before claiming any of the following:

- Student-by-student Workday agreement, advisor-approved substitutions and sheet verification.
- Successful Google Calendar and Apple Calendar imports, including date exceptions and daylight saving.
- Production analytics delivery. The root layout loads Umami only when `NEXT_PUBLIC_UMAMI_WEBSITE_ID` is set for a production build on goatplan.vercel.app.
- Usability feedback or owner screenshot approval. Automated fixtures are not a friend test.
- A deployment or public release decision. Source changes and a Git push alone do not prove deployment.

The removed source watcher is not part of current maintenance. Daily course-data
updates and cached live seats remain. No personal outreach or external account
setup is performed by the project checks.

### Doubled classes in Outlook, December 15, 2026

After one import of a D Term 2027 file into Outlook on the web, the week of
Mar 14–20 showed every class twice. The extra events were single, non-repeating
events in the export format used before commit b506fd5, one on each series'
first class day, with the same event IDs as the new file.

- For that plan (PH 1120 DS01, DS01-Multipurpose and DX15; MA 2071 DL02 and
  DD07), both the current export and the one before b506fd5 make 8 events: one
  series per meeting plus one-offs on Mar 30 and May 5. Neither makes an extra
  event on a first class day. The doubles were most likely left over from an
  older GoatPlan file imported into the same Outlook account, which Outlook kept
  when the new file reused the event IDs.
- A series could start on a day it also skipped. Every C Term 2027 Wednesday
  series started on Jan 13, which follows Monday's schedule. Series now start on
  their first real class day.
- Every event now has `SEQUENCE` and `LAST-MODIFIED`, so calendars that compare
  them treat a new file as newer than one from before. Event IDs are unchanged.
- The Export panel tells Outlook users to import into a separate calendar and
  delete it before importing a newer file.

Still to check by hand: import the new D Term file into a fresh Outlook calendar
and confirm the week of Mar 15 has no doubles. Import a C Term file and confirm
Wednesday, Jan 13 has no lab. Re-importing over an older file in Google Calendar
and Apple Calendar is not checked.

## Local integration check, November 8, 2026

The documentation refresh checked the current working tree, including the
planner-to-degree review controls, seat-test updates and phone dialog focus fix.
Local Markdown file links, heading targets, code fences and the data-format JSON
example were validated. No engine, script or generated asset files were changed.

| Check                                           | Result                                                     |
| ----------------------------------------------- | ---------------------------------------------------------- |
| `npm run lint`                                  | Passed                                                     |
| `npm run test -w web -- --maxWorkers=2`         | 1,911 passed, 10 skipped                                   |
| `npx tsc --noEmit -p apps/web/tsconfig.json`    | Passed                                                     |
| `npm run build`                                 | Passed                                                     |
| `npm run data:test`                             | 119 passed                                                 |
| `npm run test:e2e`                              | 539 passed, 9 skipped, 17 failed at screenshot comparisons |
| `npm run test:e2e -w web -- --ignore-snapshots` | 556 passed, 9 skipped; matches CI configuration            |

The default-concurrency unit run initially hit six timeouts while other checks
were running. The complete lower-concurrency rerun passed. The recorded E2E
failures are in calendar selection, lab previews, professor controls, sorting,
the guide and visit banners. Comparison images include an older planner header,
sidebar and instructor-link layout. They have not been silently regenerated.
The full local screenshot suite is therefore not green. CI explicitly skips
these platform-specific comparisons; its behavior-only command is
`npm run test:e2e -w web -- --ignore-snapshots`.

A later stress run of the phone menu-close test (`--repeat-each=20 --workers=3`)
still failed the More actions focus assertion in 3 runs, with 17 passing. The
December 14 check below found the cause and fixed it. No debug instrumentation
remains in source.

Git integration was also blocked when the workspace denied creating
`.git/index.lock`. The checked edits were not committed, merged or pushed by that
attempt. Re-run verification and integration when Git writes and browser startup
are available.

## End-to-end fix, December 14, 2026

The CI end-to-end job had failed on `main` since November 21. Branch
`fix/e2e-green-main` (pull request #8) fixed it. `theme-views.spec.ts` still
expected the calendar event title from before the Outlook export change, and the
phone menu focus test failed intermittently.

The menu failure was an app bug. `usePhoneViewport` started as `false` on every
mount, not only during hydration. Share and Export opened from the ⋯ menu
therefore showed the desktop popover for one frame before the phone sheet
replaced it. An Escape in that frame closed the menu first. The sheet then opened
inside the hidden menu as an invisible modal, and focus fell to the page body.
Browser logging showed no dialog close event in the failing runs, so the dialog's
focus handlers were not racing. The hook now uses `useSyncExternalStore`.
Hydration still starts as `false`, and anything mounted later reads the real
viewport on its first render. A Vitest regression test covers the first render.

| Check                                             | Result                                      |
| ------------------------------------------------- | ------------------------------------------- |
| `npm run lint`                                    | Passed                                      |
| `npm run test:degree-sheets -w web`               | 45 passed                                   |
| `npm run build`                                   | Passed                                      |
| `npm run test -w web`                             | 2,009 passed, 10 skipped                    |
| `npm run test:e2e -w web -- --ignore-snapshots`   | 560 passed, 9 skipped in each of three runs |
| CI end-to-end job on pull request #8              | 557 passed, 12 skipped                      |
| Menu stress run, `production` project, before fix | 2 failed in 150 runs                        |
| Menu stress run, `production` project, after fix  | 320 of 320 passed                           |
| Menu stress run, `phone` project, after fix       | 20 of 20 passed                             |

CI skips three more tests than a local run because three `desktop-scale.spec.ts`
checks run only on macOS. Screenshot baselines were not changed.

## Launch fixes, December 16, 2026

Branch `launch-polish` made four changes before sharing the app with students:

- Shared links show a generated 1200x630 preview (`app/opengraph-image.tsx`,
  re-exported as `twitter-image`): the logo, "Build your WPI schedule in
  seconds" and a week of classes. The local production build served a 73 KB
  PNG at `/opengraph-image`. `og:url` now names each page. The preview uses
  next/og's default font, not DM Sans.
- "Not affiliated with WPI" is in the planner sidebar footer, the phone footer
  and the desktop My degree footer.
- My degree shows a Beta badge and "Check your progress against Workday before
  you rely on it." while the selected sheet is beta.
- Feedback links open `NEXT_PUBLIC_FEEDBACK_URL` when it is set at build time,
  otherwise a GitHub issue. The variable is not set in Vercel yet.

| Check                                           | Result                                                     |
| ----------------------------------------------- | ---------------------------------------------------------- |
| `npm run lint`                                  | Passed                                                     |
| `npm run test`                                  | 2,029 passed, 10 skipped                                   |
| `npm run build`                                 | Passed                                                     |
| `npm run test:e2e`                              | 543 passed, 9 skipped, 17 failed at screenshot comparisons |
| `npm run test:e2e -w web -- --ignore-snapshots` | 560 passed, 9 skipped                                      |

The 17 screenshot failures are the same specs as the November 8 list. The new
sidebar line adds to their differences, but no other screenshot test broke.
Baselines were not regenerated. Link previews in iMessage, Discord, LinkedIn
and Reddit were not checked after deployment.
