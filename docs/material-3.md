# Scouty interface

Scouty uses a small, dependency-free set of Material Design 3 patterns. Content
and actions still run through the existing Next.js pages, API routes and
database. There is no change to Cloudflare, the database schema, sign-in or
Reader configuration.

- **Color and type:** semantic Material color roles in `src/app/globals.css`,
  Roboto with a system fallback, and quieter colors for supporting text.
- **Navigation:** the Library, Compare and Settings destinations move from a
  bottom navigation bar to a rail at 600 px, then to a labeled rail at 1,000 px.
- **Hierarchy:** filled buttons for primary actions, tonal/outlined buttons
  for supporting actions, low-elevation surfaces, and a consistent app bar.
- **Keyboard and narrow screens:** native labels, controls and modal dialog;
  visible focus, active navigation, reduced-motion support and independently
  scrollable data tables. Reports keep a direct path back to the library.

References: [adaptive scaffold](https://m3.material.io/m3/pages/scaffold),
[navigation rail](https://m3.material.io/components/navigation-rail/guidelines),
[color roles](https://m3.material.io/styles/color/the-color-system/),
[typography](https://m3.material.io/styles/typography/applying-type), and
[buttons](https://m3.material.io/components/buttons).

Before release, run `npm test`, `npm run lint`, `npx tsc --noEmit` and
`npm run build:cloudflare`. Review Library, add/import, Compare, report pages
and Settings at desktop and mobile widths with disposable data. Don't use
the production library or Reader allowance for UI verification.
