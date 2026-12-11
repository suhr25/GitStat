# GitStat

A GitHub analytics dashboard and profile README card studio built with Next.js 15, React, and Recharts.

## Features

- Lines of code: lines added and removed week by week (linear or compressed scale), net change, lines per repository, commit-size distribution, and the largest commit.
- Pull requests: merged, open, and closed counts, merge rate, median time to merge, lines merged, and PR-size distribution.
- Contribution totals for every year since the account was created, plus monthly activity, a commit-time punchcard, weekday analysis, cumulative momentum, and an aligned contribution calendar.
- Current and longest streaks, active days, followers, and repository stars.
- Search and sort public projects by stars, forks, or recent updates.
- All-time external merged PR analysis with expandable organization and repository details.
- README studio with Midnight, Ocean, and Paper themes, compact layout, live SVG preview, Markdown copying, and SVG downloads.
- JSON dashboard export, responsive layouts, keyboard focus states, and reduced-motion support.

## Run locally

1. Use Node.js 22.13 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `GITHUB_TOKEN` to a valid GitHub personal access token with public read access.
4. Run `npm run dev` and visit `http://localhost:3000`.

The token stays on the server. Never prefix it with `NEXT_PUBLIC_`.

## Data reliability

The GitHub client handles authentication failures, HTTP errors, timeouts, rate limits, and malformed responses explicitly. A failed monthly or PR-analysis request does not discard the main profile. Missing or invalid authentication falls back to the public REST API for profile and repository information. Charts and cards label missing contribution data as unavailable instead of treating it as real zero activity. Public REST requests have lower rate limits.

Profile and API requests revalidate hourly. The card loads only the data its options show. GitHub's image proxy gives up on slow images, so a card answers within 3.5 seconds: anything still loading is left out, the response is cached for 30 seconds only, and loading finishes in the background so the next view is complete. Embedded SVGs also send shared cache headers. Downloads are snapshots. GitHub and its image proxy can cache embedded cards longer than one hour.

Lines of code come from the user's own commits on the default branch of up to 30 repositories: those GitHub credits with the most commits in the last 12 months (any owner), then recently pushed repositories the user owns. Up to 500 commits per repository are read. Merge commits are counted but their diffs are skipped, so merged changes are not counted twice. Commit times are shown in UTC. Pull request sizes and merge times use the latest 500 pull requests. Year-by-year totals are fetched in groups of three years to stay within GitHub's gateway limits.

Repository and language analysis covers up to 100 public owner repositories, excluding forks. In authenticated mode these are selected by stars; fallback mode selects the 100 most recently updated repositories. Stars refer to the analyzed set, not every repository on GitHub. Language proportions use byte counts. External merged PR searches cover up to 1,000 PRs and show the analyzed scope. The annual contribution calendar and monthly windows cover slightly different periods: the calendar is a rolling year, while monthly charts cover the current month and preceding 11 calendar months.

## README cards

Open a profile and scroll to README card. Pick a theme and accent color, choose up to six stats, a chart (monthly activity, contribution calendar, lines of code, or none), and whether to show the avatar, languages, animation, and a tagline. Then copy the Markdown or HTML into your GitHub profile's `README.md`:

```md
[![GitHub stats](https://YOUR_DOMAIN/api/card/octocat?theme=aurora&stats=contributions,prs,lines&chart=calendar)](https://YOUR_DOMAIN/octocat)
```

Every option lives in the image URL, so the embedded card matches the preview:

| Parameter | Values | Default |
| --- | --- | --- |
| `theme` | `midnight`, `aurora`, `ocean`, `sunset`, `graphite`, `paper` | `midnight` |
| `accent` | 6-digit hex without `#`, such as `ff7aa8` | theme accent |
| `stats` | up to 6 of `contributions`, `lifetime`, `commits`, `prs`, `mergeRate`, `lines`, `added`, `reviews`, `issues`, `stars`, `followers`, `repos`, `streak`, `longest`, `active` | `contributions,commits,prs,lines` |
| `chart` | `activity`, `calendar`, `lines`, `none` | `activity` |
| `avatar`, `langs`, `anim` | `0` to hide or turn off | shown |
| `title` | tagline, up to 40 characters | none |

Copy the code from your deployed site, not from `localhost`: GitHub loads README images from its own servers, so a `localhost` link shows as a broken image. On Vercel, copied links use the production domain automatically. Elsewhere, set `SITE_URL` to your public address. Add `download=true` for an attachment response. The old `compact=true` flag still works and hides the chart and languages. Text is XML-escaped and invalid values fall back to defaults. The avatar is embedded as a data URI because GitHub's image proxy blocks external requests from inside SVGs. Animations respect `prefers-reduced-motion`.

## Deployment and troubleshooting

In Vercel, add `GITHUB_TOKEN` under Project Settings > Environment Variables for Production and Preview as needed, then redeploy. A local `.env.local` does not configure Vercel. If the previous site displayed "GitHub returned no data", the old loader was hiding the HTTP status, so that message alone did not identify the underlying cause. Check token validity, GitHub API availability, and rate limits. The updated loader distinguishes these conditions and uses public profile mode when possible.

## Validation

- `npm run lint`: TypeScript validation.
- `npm test`: isolated regression tests for authentication fallback, partial API failures, rate-limit handling, username validation, monthly boundaries, and escaped SVG themes. Uses Node's built-in TypeScript transformer; no GitHub token or live API is required.
- `npm run build`: production build and route validation.
- `npm start`: serve the production build.
