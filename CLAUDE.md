# Notes for Claude

- `/redirects` (src/app/redirects/page.tsx) lists every page in the portal. When you add, rename or remove a page, update that list in the same change. `npm run check:pages` (also run by `npm run build`) fails if a page is missing.
