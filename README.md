# InRange

Shows blood test results on a 3D human body, explains each one in plain words, and compares them with earlier reports.

**Prototype. Not for medical use.** Limits and explanations in `src/data/parameters.ts` need review by a qualified doctor.

## Run

    npm install
    npm run dev      # http://localhost:5173
    npm test
    npm run build

## Ask AI

Put an OpenAI key in `.env` (see `.env.example`). `server/chat.mjs` sends questions to OpenAI, so the key stays off the browser. It works with `npm run dev` and `npm run preview`. Online, `npm start` runs it.

Only signed-in people can ask, so it needs the account setup below. The server checks each sign-in with Supabase and counts questions there: 30 a day per person (change it in `use_ai()` in `supabase/setup.sql`), and 15 a minute.

## Accounts (optional)
People can sign in with Google and choose to save their reports online. Without the two `VITE_SUPABASE_` settings in `.env`, the app runs with no accounts.

1. Create a Supabase project and put its URL and **publishable** key in `.env`. Never use the secret key here.
2. Paste `supabase/setup.sql` into the Supabase SQL Editor and run it. It creates the tables for reports and for the Ask AI allowance, and rules so each person can only reach their own rows.
3. Turn on Google under Authentication, and add the site's address under URL Configuration.

Reports always live on the device first. `src/lib/sync.ts` decides what to copy each way, `src/lib/account.ts` does the talking. PDF copies are never uploaded.

## Where things are

- `src/data/parameters.ts`: the 28 supported tests, with ranges, limits and explanations
- `src/data/sampleReports.ts`: invented reports shown until you add your own
- `src/lib/assess.ts`: fixed rules for flags, changes and doctor suggestions (tests beside it)
- `src/lib/pdfText.ts`: pulls text rows out of a PDF, in the browser
- `src/lib/parseReport.ts`: finds tests, values, units, ranges and the date in those rows (tests beside it)
- `server/chat.mjs`: the assistant's rules and its connection to OpenAI
- `src/body/BodyScene.ts`: the 3D scene (camera, layers, glow, blood flow)
- `src/body/extras.ts`: simplified thyroid, ribs, arm bones and limb vessels, which the model lacks
- `src/components/Landing.tsx`: introduction at `#/home`, and the first screen until there are reports
- `src/components/Explorer.tsx`, `Body3D.tsx`: the 3D screen, labels and tour
- `src/components/BodyMap.tsx`: flat drawing, used when 3D is not available
- `public/body-female.glb`, `body-male.glb`: the body models, made by `scripts/build-body.mjs`
- `src/lib/people.ts`, `src/components/People.tsx`: one profile per person

- `src/lib/tour.ts`, `src/components/Tour.tsx`: guided tour. Reads aloud only with voices that run on the device (tests beside it)
- `src/components/Timeline.tsx`: report dates, and playback through them
- `src/lib/rangeMap.ts`, `src/components/RangeMap.tsx`: every test placed against its own range (tests beside it)
- `src/lib/doctor.ts`, `src/components/Doctor.tsx`, `DoctorSheet.tsx`: one summary of several reports for a doctor, to print or save as a PDF (tests beside it)
- `src/lib/visit.ts`, `src/components/VisitList.tsx`: questions for the doctor, added to the printed page. Kept in local storage, not in backups (tests beside it)
- `src/lib/palette.ts`, `src/components/Palette.tsx`: search, opened with ⌘K or Ctrl+K (tests beside it)
- `src/lib/theme.ts`: light and dark, following the device until switched

- `src/seo/render.tsx`, `scripts/prerender.mjs`: pages that search engines can read without JavaScript (landing page, one per test, two guides), sitemap and structured data. `npm run build` writes them. Tests beside it

Storage keys and backup files still say `human-anatomy`, the old name, so saved reports and old backups keep working.

## Installing it, and using it offline

InRange is a PWA. In Chrome or Edge, install it from the Reports or About page. On an iPhone, use Safari: Share, then "Add to Home Screen".

- After the first visit to the app, the 3D body, saved reports and PDF reading work without a connection. Signing in, syncing and Ask AI still need one.
- `npm run build` writes `dist/sw.js` from `scripts/sw.js`. It stores the app's own files only, never reports or `/api/` answers.
- A new deploy shows "A new version of InRange is ready" and waits for the person to press Update.
- It needs https or localhost, and it is off in `npm run dev`. To try it, run `npm run build && npm start`.

## Going online

`npm start` runs the built app and Ask AI on one port (`server/index.mjs`). Any host that runs Node 22 or newer works.

On Render: New > Blueprint, pick this repository, and fill in the values it asks for. `render.yaml` holds the rest. The `VITE_` values are built into the pages, so rebuild after changing them.

After the first deploy:

1. In Supabase, under Authentication > URL Configuration, set the Site URL to the new address and add `https://your-address/**` to the redirect URLs.
2. When the final domain is ready, set `SITE_URL` to it and rebuild. This adds the sitemap and preview images. Then submit `/sitemap.xml` in Google Search Console.
3. Have a doctor review `src/data/parameters.ts`. Its text is also on the public test pages.

## Credits

3D body adapted from the 3D Reference Organ Sets for United, Male and Female, v1.10, [Human Reference Atlas](https://humanatlas.io/3d-reference-library), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Parts merged, simplified, smoothed and compressed. Keep this credit, and the one on the About page.

## History and storage

- `src/lib/history.ts`: earlier versions of a report, restore, and backup files (tests beside it)
- `src/lib/files.ts`: PDF copies, kept in IndexedDB
- `src/components/Reports.tsx`: timeline and the table of every result over time

## Not built yet

Sign in with Apple, reading scans or photos, and alerts outside the app. PDFs must contain real text, and the person confirms every value before saving. Reports are kept, unencrypted, in this browser's local storage, and in the account of people who choose that.
