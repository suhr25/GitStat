const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stripTypeScriptTypes } = require('node:module');
const fs = require('node:fs');
function load(file) {
  let source = (file.endsWith('card.ts') ? fs.readFileSync('lib/stats.ts', 'utf8') + '\n' : '') + fs.readFileSync(file, 'utf8');
  source = source.replace(/import \{ streaks \} from "\.\/stats";/g, '').replace(/import "server-only";/g, '').replace(/import \{ cache \} from "react";/g, 'const cache = fn => fn;').replace(/import type .*?;\r?\n/g, '').replace(/export /g, '');
  const names = file.endsWith('card.ts') ? 'renderCard, escapeXml, parseCardOptions, cardQuery, DEFAULT_CARD' : 'getDashboard, GitHubError, monthRange, summarizeCommits';
  return new Function(stripTypeScriptTypes(source, { mode: 'transform' }) + `\nreturn {${names}};`)();
}
const { getDashboard, GitHubError, monthRange, summarizeCommits } = load('lib/github.ts');
const { renderCard, parseCardOptions, cardQuery, DEFAULT_CARD } = load('lib/card.ts');
const publicUser = { login: 'octocat', name: 'Octo <script>', bio: null, location: null, avatar_url: 'https://avatars.githubusercontent.com/u/1', html_url: 'https://github.com/octocat', followers: 5, following: 2, public_repos: 1, created_at: '2011-01-01T00:00:00Z' };
const repo = { name: 'hello', description: 'world', html_url: 'https://github.com/octocat/hello', stargazers_count: 4, forks_count: 1, language: 'TypeScript', updated_at: '2026-01-01', fork: false };
const mainUser = { login: 'octocat', name: 'Octo', bio: null, location: null, avatarUrl: publicUser.avatar_url, url: publicUser.html_url, followers: { totalCount: 5 }, following: { totalCount: 2 }, createdAt: publicUser.created_at, repositories: { totalCount: 0, nodes: [] }, contributionsCollection: { contributionCalendar: { totalContributions: 7, weeks: [{ contributionDays: [{ date: '2026-01-01', contributionCount: 7, contributionLevel: 'FOURTH_QUARTILE' }] }] } } };
const response = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
test('invalid and expired token falls back to public profile without fabricating history', async () => {
  process.env.GITHUB_TOKEN = 'test-only-invalid';
  global.fetch = async url => url.endsWith('/graphql') ? response({ message: 'Bad credentials' }, 401) : url.includes('/repos?') ? response([repo]) : response(publicUser);
  const data = await getDashboard('octocat');
  assert.equal(data.source, 'public'); assert.equal(data.repos[0].stars, 4); assert.deepEqual(data.calendar, []); assert.ok(data.warnings.length);
  const card = renderCard(data); assert.match(card, /Unavailable/); assert.match(card, /Octo &lt;script&gt;/); assert.doesNotMatch(card, /<script>/);
});
test('secondary failures preserve the main profile and calendar', async () => {
  global.fetch = async (_, options) => JSON.parse(options.body).query.includes('query Dashboard') ? response({ data: { user: mainUser } }) : response({ message: 'Unavailable' }, 502);
  const data = await getDashboard('octocat');
  assert.equal(data.source, 'graphql'); assert.equal(data.totalContributions, 7); assert.equal(data.calendar[0].level, 4);
  for (const w of ['Monthly breakdown', 'Open-source impact', 'Year-by-year history', 'Lines-of-code analysis', 'Pull request analysis']) assert.ok(data.warnings.some(x => x.startsWith(w)), w);
  assert.equal(data.code, null); assert.equal(data.pulls, null); assert.deepEqual(data.yearly, []);
});
test('rate limits retain the reset time and do not issue public fallback requests', async () => {
  global.fetch = async url => { assert.ok(url.endsWith('/graphql')); return response({}, 429, { 'x-ratelimit-reset': '1800000000' }); };
  await assert.rejects(getDashboard('octocat'), e => e instanceof GitHubError && e.kind === 'rate-limit' && !!e.resetAt);
});
test('nonexistent public users remain not found', async () => {
  delete process.env.GITHUB_TOKEN;
  global.fetch = async () => response({}, 404);
  await assert.rejects(getDashboard('unknown'), e => e.kind === 'not-found');
});
test('invalid usernames never call GitHub', async () => {
  global.fetch = async () => { throw Error('Should not fetch'); };
  await assert.rejects(getDashboard('../admin'), e => e.kind === 'not-found');
});
test('calendar month ranges are adjacent without overlapping', () => {
  for (let i=0;i<11;i++) assert.equal(Date.parse(monthRange(i).end) + 1, Date.parse(monthRange(i+1).start));
});
test('cards render every theme safely and respond to options', () => {
  const data = { login: 'octocat', name: 'A & B', source: 'graphql', totalContributions: 7, publicRepos: 1, followers: 2, repos: [{ stars: 4 }], languages: [{ name: 'TypeScript', size: 10, color: '#3178c6' }], monthly: [{ month: 'Jan', commits: 3, prs: 2, issues: 1, reviews: 1 }], calendar: [{ date: '2026-01-01', count: 2, level: 2 }], warnings: [] };
  for (const theme of ['midnight', 'aurora', 'ocean', 'sunset', 'graphite', 'paper']) {
    const svg = renderCard(data, { theme }); assert.match(svg, /A &amp; B/); assert.match(svg, /TypeScript/); assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  }
  const height = svg => Number(svg.match(/height="(\d+)"/)[1]);
  const minimal = renderCard(data, { chart: 'none', languages: false, stats: ['followers'] });
  assert.ok(height(minimal) < height(renderCard(data))); assert.doesNotMatch(minimal, /TypeScript/); assert.match(minimal, /Followers/);
  assert.match(renderCard(data, { title: '<b>dev</b>', accent: '#ff0000' }), /&lt;b&gt;dev&lt;\/b&gt;.*/); assert.match(renderCard(data, { accent: '#ff0000' }), /#ff0000/);
  assert.match(renderCard(data, { chart: 'lines' }), /Not available/);
});
test('card options round-trip through the image URL and reject bad input', () => {
  const o = parseCardOptions(new URLSearchParams('theme=aurora&accent=FF00aa&stats=prs,bogus,lines&chart=calendar&avatar=0&langs=0&anim=0&title=Hi'));
  assert.deepEqual(o, { theme: 'aurora', accent: '#ff00aa', stats: ['prs', 'lines'], chart: 'calendar', avatar: false, languages: false, animate: false, title: 'Hi' });
  assert.deepEqual(parseCardOptions(new URLSearchParams(cardQuery(o).slice(1))), o);
  assert.equal(cardQuery(DEFAULT_CARD), '');
  const bad = parseCardOptions(new URLSearchParams('theme=evil&accent=url(x)&chart=x'));
  assert.equal(bad.theme, 'midnight'); assert.equal(bad.accent, null); assert.equal(bad.chart, 'activity');
  const legacy = parseCardOptions(new URLSearchParams('theme=paper&compact=true'));
  assert.equal(legacy.chart, 'none'); assert.equal(legacy.languages, false);
});
test('commit summary skips merge diffs and buckets by UTC week, weekday and hour', () => {
  const since = new Date('2026-01-01T00:00:00Z'); const now = new Date('2026-01-20T00:00:00Z');
  const commits = [
    { repo: 'a', date: '2026-01-05T22:30:00Z', additions: 8, deletions: 2, parents: 1 },
    { repo: 'a', date: '2026-01-06T09:00:00Z', additions: 300, deletions: 100, parents: 1 },
    { repo: 'b', date: '2026-01-13T10:00:00Z', additions: 5000, deletions: 5000, parents: 2 },
    { repo: 'b', date: '2026-01-14T10:00:00Z', additions: 1, deletions: 0, parents: 1 },
  ];
  const code = summarizeCommits(commits, [{ label: 'a', url: 'https://github.com/x/a' }, { label: 'b', url: '' }], since, now, false);
  assert.equal(code.additions, 309); assert.equal(code.deletions, 102); assert.equal(code.commits, 3); assert.equal(code.mergeCommits, 1);
  assert.equal(code.weekly[0].week, '2025-12-28'); assert.equal(code.weekly[1].additions, 308); assert.equal(code.weekly[2].commits, 1);
  assert.equal(code.punchcard[1][22], 1); assert.equal(code.byRepo[0].name, 'a'); assert.equal(code.byRepo[0].url, 'https://github.com/x/a');
  assert.deepEqual(code.sizes.map(b => b.count), [2, 0, 0, 1, 0, 0]); assert.equal(code.largest.additions, 300); assert.equal(code.activeWeeks, 2);
});
