# ItemBloom Beta 19 release readiness

20 December 2026 · Development branch · Tested revision dc666a56b4b4426b80c9526f1e30b42efb01c517

**Ready for controlled browser testing. Hold pilot deployment.** Beta 18 was the integration baseline at 4aafeb1. The pilot remained at 80f47a1. All test records were synthetic.

## Verified

| Area | Evidence |
| --- | --- |
| Statistics and saved records | Node 24 passed 14 test entries across five files. Two entries cover 25 statistical scenarios with 292 assertions and 16 unified assessment scenarios with 93 assertions. Other entries cover Home, plan eligibility, review flags, editable targets, 70% legacy backup restoration, decompression and service worker behavior. |
| TOS to Item Analysis | WebKitGTK ran the browser test body with a simulated folder and real IndexedDB. Created, edited, undid, saved, copied and reopened a 20-item TOS. Imported its snapshot into a 10-examinee analysis. Reopened by name from Home and checked 20% MPS and the plan. Both source files were byte-identical after the workflow. |
| Sections | WebKitGTK created and edited a second section. Its initial MPS was 50%. The pooled result was 15/18 or 83.33% before and after reopening. |
| Imports | WebKitGTK parsed synthetic ZipGrade and EvalBee CSV and a compressed 500 × 50 Excel sheet with 5,000 blanks. Fixed a cross-window buffer compatibility failure. Excel parsing took 540 ms on one repeat. This excludes grid rendering. |
| Response entry | A 100 × 50 manual grid retained the same control during edits, multiple marks, cancellation and clearing. A single edit fell from 175 ms to 3–4 ms in local samples. Initial render still took about 1.3–1.7 seconds. Timings are illustrative. |
| Reporting | Live report and intervention browser fixtures passed, including Ctrl+wheel zoom, review prompts and teacher edits. Corrected Target Clientele placement and the help text for the 75% default. The synthetic XLSX contained three sheets. Neither Office archive contained the fixture's private learner names. |
| Print | A landscape A4 DOCX rendered via LibreOffice to four pages before the spacing fix and three afterward. Checked summary, ranked competencies and plan in order and Page 1 of 3 through Page 3 of 3. This covers the short sample only. |
| Offline | After worker activation, a loopback server rejected application requests with HTTP 503. A fresh Home frame and Item Analysis opened from cache. A separate simulated two-tab test blocked an update while one tab was busy and allowed it after both were ready. |

## Repeatable checks

Run from the repository root with Node 24.

```sh
node --test tests/home-documents.test.cjs tests/intervention.test.cjs tests/statistical-engine.test.cjs tests/unified-assessment.test.cjs tests/release-readiness.test.cjs
```

Serve the repository on a fresh localhost origin with an isolated browser profile. Open tests/live-report.html, tests/intervention-browser.html and tests/manual-entry.html individually and check for PASS. These pages exercise the application and can write synthetic data to browser storage.

## Remaining release gates

- Run both Playwright suites with Chromium installed. This environment had no runnable Chromium binary. WebKitGTK used a temporary harness, so browser-specific Playwright actions including file drops still need confirmation.
- Test real folder permissions, Save As collisions, interrupted writes and backup restoration in Chrome and Edge using copies. Verify an installed Beta 18 profile survives a cold offline restart, reconnect and update with unsaved edits in two tabs.
- Check browser print preview, Word and a physical printer with long competencies, a school logo, signatures, continuation pages, selective output and default privacy settings. Verify the CSV metadata and inspect portrait and landscape pages.
- Exercise the largest manual grids on school hardware. Check keyboard and touch use, zoom and smaller screens. Observe first-time users saving, reopening and printing both document types.

Keep the pilot unchanged until these checks are recorded and release is approved.
