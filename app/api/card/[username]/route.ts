import { getDashboard, GitHubError } from "@/lib/github";
import { parseCardOptions, renderCard } from "@/lib/card";
export const revalidate = 3600;
export const maxDuration = 60;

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

export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
  try {
    const data = await getDashboard((await params).username);
    const query = new URL(request.url).searchParams;
    const options = parseCardOptions(query);
    const avatarHref = options.avatar ? await avatarDataUri(data.avatarUrl) : undefined;
    return new Response(renderCard(data, options, { avatarHref }), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:", ...(query.get("download") === "true" ? { "Content-Disposition": `attachment; filename="gitstat-${data.login}.svg"` } : {}) } });
  } catch (error) {
    const status = error instanceof GitHubError && error.kind === "not-found" ? 404 : 503;
    return new Response("GitStat data unavailable. Please try again later.", { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
  }
}
