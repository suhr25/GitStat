import { after } from "next/server";
import { getCardData, GitHubError, type Budget } from "@/lib/github";
import { parseCardOptions, renderCard, type CardOptions } from "@/lib/card";
export const revalidate = 3600;
export const maxDuration = 60;

// GitHub's image proxy gives up on slow images and shows a broken icon, so the card answers
// within this budget even when GitHub is slow, and finishes loading in the background.
const BUDGET_MS = 3500;
const FULL = "public, s-maxage=3600, stale-while-revalidate=86400";
const SHORT = "public, max-age=0, s-maxage=30";

// GitHub shows README images through a proxy that blocks external requests from inside
// the SVG, so the avatar is embedded as a data URI.
async function avatarDataUri(url: string) {
  try {
    const response = await fetch(url + (url.includes("?") ? "&" : "?") + "s=112", { signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("image/")) return undefined;
    return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`;
  } catch { return undefined; }
}

// Only the data the chosen card shows is fetched.
function cardNeeds(o: CardOptions) {
  return {
    repos: o.languages || o.stats.includes("stars"),
    monthly: o.chart === "activity",
    yearly: o.stats.includes("lifetime"),
    code: o.chart === "lines" || o.stats.includes("lines") || o.stats.includes("added"),
  };
}

const svgHeaders = (cache: string) => ({ "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": cache, "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:" });

// Shown when even the profile is not back in time. The proxy fetches again on the next view.
function loadingCard(login: string) {
  const name = login.replace(/[^a-zA-Z0-9-]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="120" viewBox="0 0 720 120" role="img" aria-label="GitStat card for ${name} is loading"><rect width="720" height="120" rx="20" fill="#0d1117" stroke="#30363d"/><text x="32" y="54" fill="#e6edf3" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="20" font-weight="700">@${name}</text><text x="32" y="82" fill="#8b949e" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="14">Gathering stats from GitHub. Reload the page in a moment to see the card.</text></svg>`;
}

export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
  const login = (await params).username.trim().replace(/^@/, "");
  const query = new URL(request.url).searchParams;
  const options = parseCardOptions(query);
  const budget: Budget = { ms: BUDGET_MS, pending: [] };
  const deadline = Date.now() + BUDGET_MS;
  // The avatar loads alongside the stats instead of after them.
  const avatar = options.avatar && /^[a-zA-Z0-9-]{1,39}$/.test(login) ? avatarDataUri(`https://avatars.githubusercontent.com/${login}`) : Promise.resolve(undefined);
  // Requests still running when the response goes out keep going, so the next view is complete.
  after(() => Promise.allSettled([...budget.pending, avatar]));
  try {
    const data = await getCardData(login, cardNeeds(options), budget);
    const late = Symbol("late");
    const picture = options.avatar ? await Promise.race([avatar, new Promise<typeof late>(r => setTimeout(() => r(late), Math.max(0, deadline - Date.now())))]) : undefined;
    const avatarHref = picture === late ? undefined : picture;
    const complete = !data.incomplete && picture !== late;
    return new Response(renderCard(data, options, { avatarHref }), { headers: { ...svgHeaders(complete ? FULL : SHORT), ...(query.get("download") === "true" ? { "Content-Disposition": `attachment; filename="gitstat-${data.login}.svg"` } : {}) } });
  } catch (error) {
    if (error instanceof GitHubError && error.kind === "timeout") return new Response(loadingCard(login), { headers: svgHeaders(SHORT) });
    const status = error instanceof GitHubError && error.kind === "not-found" ? 404 : 503;
    return new Response("GitStat data unavailable. Please try again later.", { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
  }
}
