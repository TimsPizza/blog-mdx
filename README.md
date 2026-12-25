This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Local admin access

Run `pnpm dev:admin` and open [Admin](http://127.0.0.1:3000/admin) to skip
GitHub sign-in for admin pages and their APIs. This command binds to loopback.
It uses the configured data sources, so edits can change real articles and data.
Keep this server private. Restart with `pnpm dev` to test normal authentication.

### Article reading analytics

Apply [0001 reading progress](drizzle/0001_reading_progress.sql) and then
[0002 visit completion](drizzle/0002_visit_completion.sql) to the existing D1
database **before deploying**. Skip migrations already applied. For a new database, apply the SQL
files in `drizzle/` in numeric order. Existing visits keep their original counts
and show no samples. Open **Admin → Visits** and expand a new visit to inspect
its chart. Hover, tap or use the arrow keys to inspect individual timestamps.

Each page view gets its own random key. Depth measures the viewport bottom
between the first body element and the comments. A short post can start at
100%. Active time estimates how long the article was visible. It excludes
hidden tabs, time outside the article, idle periods beyond 60 seconds and
sampling gaps over three seconds.

**Completed** means the reader scrolled down to the comments after the page,
article layout and initial comments request were ready. If comments are already
visible, they must move up during a downward scroll. The first qualifying scroll
sets `visits.completed_at` once for that visit, independently of depth samples.
This indicates the reader reached the end, without verifying comprehension.

The tracker checkpoints one sample per second locally. It sends batches every
15 seconds and on hide or navigation, up to 1,440 batches per visit. Pending
uploads use at most 100 local storage entries and expire on replay after 24
hours. The site retries on load, reconnect and periodically. Delivery is best
effort if storage is disabled, cleared or the reader never returns. D1 stores
the samples alongside the existing visit metadata until the visit is deleted.

### Inline comments

Apply [0003 inline comments](drizzle/0003_inline_comments.sql) once **before deploying**
this version. Existing comments have a null anchor and remain in the discussion.
On supporting browsers, select up to 1,000 characters of article text and click
the comment icon. With inline comments enabled, touch selection in article text
suppresses the browser context menu where supported. Turn off inline comments in
the article header to restore the native menu. Code blocks,
tables and media are excluded. Comments and replies go through the existing
approval queue. Admin search includes quoted passages.

Pins group threads in the same paragraph and merge adjacent groups based on
their rendered spacing. Tap a count to read the threads and use the arrows to
switch passages. Quotes include surrounding text and normalized offsets so
penciled can relocate them after edits. If a passage cannot be located or the
browser lacks CSS Custom Highlights, the quote stays in the bottom discussion.
Public responses hide historical IP-based names. New posts display as anonymous.

## Tests

Run `pnpm test` locally, or `pnpm test tests/content-cache-runtime.test.ts` for the
article request and cache tests. The suites use an in-memory GitHub API and require
no credentials or network access. They pass real `Request` objects to the article
route and verify its responses after Next.js completes cache revalidation.

Content reads check the current GitHub commit and cache the file list and each
successful article at that revision. A failed article read is logged and omitted
from the list for that request. The next request can retry it at the same revision.
Every committed file write immediately expires the shared Next.js tag and revalidates
content routes, including when a later step of the request fails.
Revalidation affects subsequent requests; it does not push updates to open browser tabs.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# blog-mdx
# blog-mdx
