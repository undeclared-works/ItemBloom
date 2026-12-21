# ItemBloom Beta 21 RC1

## A quick tour for teachers

Start on **Home**. Click **Table of Specifications** or **Item Analysis** to filter Recent Documents. If prompted, reconnect the folder where you keep your TOS files.

Open **My TOS** or **My Reports** to work directly on the page. The left sidebar groups commands and folds away for more space. Turn on **Show editable areas** to find clickable parts. Drag the page to move around, or hold Ctrl and scroll to zoom.

Saved TOS files open read-only. Choose **Unlock editing** to make changes. Item Analysis uses an independent copy of the imported TOS and recalculates as you edit. New analyses start with a 75% passing threshold. Both learner proficiency scales appear by default, and you can choose which to print. Competencies use the seven-level mastery interpretation.

Save your work before updating. Open ItemBloom online once to receive the update, then return to Home and let it finish before going offline.

## Release checks · 22 December 2026

- All 28 automated tests passed in Node and Chromium, including the Beta 14 upgrade test. The standalone proficiency and intervention browser checks also passed.
- Beta 14 generated the synthetic files used for compatibility checks. A Grade 9, 50-item TOS retained its subject and placement matrix. A two-section Item Analysis retained the saved IndexedDB snapshot and reopened offline at 15/18 correct (83.33%). Local storage survived. The update ran on a local server at the same application path. The busy-tab check used a simulation.
- A4 PDF checks covered the TOS, combined reports and a 55-row pagination test in both orientations. The page numbers, margins and four signatories were checked. The report now paginates without executing scripts in the preview. Undo preserves signatories across rapid competency changes.
- Scope was desktop Chromium with synthetic records. Personal saved files, physical printers and other browsers were outside this run.

## Recovery for maintainers

The live Home HTML and service worker matched Beta 14 at commit [80f47a1](https://github.com/undeclared-works/ItemBloom/commit/80f47a1aa9ece2a896dfece8ff7cb1c1053341f0). The [rollback branch](https://github.com/undeclared-works/ItemBloom/tree/rollback/pilot-beta14-20261222) preserves that version.

Before rolling back, back up any documents changed in the new version. Restore the saved commit's tree as a new commit on the publishing branch and deploy at the same URL. Check the online version at Home, then reload offline. Keep site data intact. The recovery branch covers application code only. Test newer documents on copies before using them with Beta 14.

To repeat the upgrade test, set ITEMBLOOM_PILOT to a separate checkout of the rollback branch and run the following with Node and Playwright Chromium installed.

```sh
node --test --test-concurrency=1 tests/*.test.cjs
```
