import Link from "next/link";
import { notFound } from "next/navigation";
import Dashboard from "@/components/dashboard";
import { getDashboard, GitHubError } from "@/lib/github";
export const revalidate = 3600;
export const maxDuration = 60;
export default async function UserPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  try { return <Dashboard data={await getDashboard(username)} />; }
  catch (error) {
    if (error instanceof GitHubError && error.kind === "not-found") notFound();
    const message = error instanceof GitHubError ? error.message : "An unexpected error occurred. Please try again.";
    const reset = error instanceof GitHubError && error.resetAt ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(error.resetAt)) : null;
    return <main className="mx-auto flex min-h-screen max-w-xl items-center px-5"><section className="panel w-full"><Link href="/" className="brand mb-8">gitstat<span className="text-lime-300">.</span></Link><p className="eyebrow">Connection interrupted</p><h1 className="mt-3 text-3xl font-semibold">A brief pause in the story.</h1><p className="mt-4 subtle text-sm leading-7">{message}{reset ? ` Try again after ${reset} UTC.` : ""}</p><div className="flex gap-3 mt-7"><a href={`/${encodeURIComponent(username)}`} className="button-primary">Try again &#8599;</a><Link href="/" className="button-secondary">Search another profile</Link></div></section></main>;
  }
}
