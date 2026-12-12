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
