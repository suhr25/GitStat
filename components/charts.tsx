"use client";
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import type { Bucket, CalendarDay, CodeStats, GitHubDashboard, YearStats } from "@/lib/github";

// Validated against the panel surface (#141923): categorical slots pass CVD and contrast checks.
export const series = { commits: "#338ced", prs: "#e76624", issues: "#00a888", reviews: "#d28e05" };
export const diff = { added: "#b0eb54", removed: "#eb6263" };
const SURFACE = "#141923";
const GRID = "#232a39";
const axis = { fill: "#8a95ab", fontSize: 11 };
const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

type Row = { name: string; value: string; color?: string };
function TooltipCard({ title, rows, footer }: { title: string; rows: Row[]; footer?: string }) {
  return <div className="chart-tooltip"><p className="chart-tooltip-title">{title}</p><ul>{rows.map(r => <li key={r.name}>{r.color && <span className="swatch" style={{ background: r.color }} />}<span>{r.name}</span><strong>{r.value}</strong></li>)}</ul>{footer && <p className="chart-tooltip-footer">{footer}</p>}</div>;
}
function Legend({ items }: { items: { name: string; color: string }[] }) {
  return <ul className="chart-legend">{items.map(i => <li key={i.name}><span className="swatch" style={{ background: i.color }} />{i.name}</li>)}</ul>;
}
const weekLabel = (week: string) => { const start = new Date(week + "T00:00:00Z"); const end = new Date(start.getTime() + 6 * 86400000); const f = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); return `${f(start)} – ${f(end)}`; };

export function ChurnChart({ weekly }: { weekly: CodeStats["weekly"] }) {
  const [scale, setScale] = useState<"sqrt" | "linear">("sqrt");
  // The compressed view plots signed square roots; ticks are placed at round real values.
  const f = (v: number) => scale === "sqrt" ? Math.sign(v) * Math.sqrt(Math.abs(v)) : v;
  const inverse = (v: number) => scale === "sqrt" ? Math.sign(v) * v * v : v;
  const data = weekly.map(w => ({ ...w, up: f(w.additions), down: -f(w.deletions) }));
  const ticks = weekly.filter(w => Number(w.week.slice(8, 10)) <= 7).map(w => w.week);
  const peak = Math.max(1, ...weekly.map(w => Math.max(w.additions, w.deletions)));
  const round = (v: number) => { if (v < 1) return 0; const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 2.5, 5, 10].map(m => m * p).reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); };
  const levels = [...new Set((scale === "sqrt" ? [1 / 3, 2 / 3, 1].map(s => round(Math.pow(s * Math.sqrt(peak), 2))) : [0.5, 1].map(s => round(s * peak))).filter(v => v > 0))];
  const yTicks = [0, ...levels.flatMap(v => [f(v), -f(v)])].sort((a, b) => a - b);
  const top = f(Math.max(peak, ...levels));
  const content = ({ active, payload }: TooltipProps<number, string>) => {
    const w = active && payload?.[0]?.payload as (typeof data)[number] | undefined; if (!w) return null;
    return <TooltipCard title={weekLabel(w.week)} rows={[{ name: "Added", value: "+" + number.format(w.additions), color: diff.added }, { name: "Removed", value: "−" + number.format(w.deletions), color: diff.removed }, { name: "Commits", value: number.format(w.commits) }]} footer={w.commits ? `Net ${w.additions - w.deletions >= 0 ? "+" : "−"}${number.format(Math.abs(w.additions - w.deletions))} lines` : "No commits this week"} />;
  };
  return <div>
    <div className="chart-controls"><Legend items={[{ name: "Lines added", color: diff.added }, { name: "Lines removed", color: diff.removed }]} /><div className="segmented" role="group" aria-label="Vertical scale"><button onClick={() => setScale("sqrt")} aria-pressed={scale === "sqrt"}>Compressed</button><button onClick={() => setScale("linear")} aria-pressed={scale === "linear"}>Linear</button></div></div>
    <div className="h-72" aria-hidden="true"><ResponsiveContainer><BarChart data={data} stackOffset="sign" barCategoryGap={2} margin={{ left: 4, right: 4, top: 8, bottom: 0 }}>
      <CartesianGrid stroke={GRID} vertical={false} />
      <XAxis dataKey="week" ticks={ticks} tickFormatter={v => new Date(v + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} tick={axis} tickLine={false} axisLine={false} interval={0} />
      <YAxis domain={[-top, top]} ticks={yTicks} tickFormatter={v => { const real = Math.round(inverse(v)); return (real > 0 ? "+" : real < 0 ? "−" : "") + compact.format(Math.abs(real)); }} tick={axis} tickLine={false} axisLine={false} width={48} />
      <ReferenceLine y={0} stroke="#3a4458" />
      <Tooltip content={content} cursor={{ fill: "#ffffff0a" }} />
      <Bar dataKey="up" stackId="d" fill={diff.added} radius={[3, 3, 0, 0]} animationDuration={900} />
      <Bar dataKey="down" stackId="d" fill={diff.removed} radius={[3, 3, 0, 0]} animationDuration={900} />
    </BarChart></ResponsiveContainer></div>
    <p className="chart-note">{scale === "sqrt" ? "Square-root scale, so quiet weeks stay visible next to big ones. Axis labels show real line counts." : "Linear scale: bar height is proportional to lines changed."}</p>
    <details className="chart-table"><summary>Weekly data table</summary><div className="overflow-x-auto max-h-72"><table><thead><tr><th>Week</th><th>Added</th><th>Removed</th><th>Commits</th></tr></thead><tbody>{weekly.filter(w => w.commits).map(w => <tr key={w.week}><td>{weekLabel(w.week)}</td><td>+{number.format(w.additions)}</td><td>−{number.format(w.deletions)}</td><td>{w.commits}</td></tr>)}</tbody></table></div></details>
  </div>;
}

const activityKeys = [{ key: "commits", name: "Commits" }, { key: "prs", name: "Pull requests" }, { key: "issues", name: "Issues" }, { key: "reviews", name: "Reviews" }] as const;
export function ActivityChart({ data }: { data: GitHubDashboard["monthly"] }) {
  const content = ({ active, payload, label }: TooltipProps<number, string>) => {
    const m = active && payload?.[0]?.payload as GitHubDashboard["monthly"][number] | undefined; if (!m) return null;
    return <TooltipCard title={String(label)} rows={activityKeys.map(k => ({ name: k.name, value: number.format(m[k.key]), color: series[k.key] }))} footer={`${number.format(m.commits + m.prs + m.issues + m.reviews)} contributions`} />;
  };
  return <><Legend items={activityKeys.map(k => ({ name: k.name, color: series[k.key] }))} /><div className="mt-3 h-64" aria-hidden="true"><ResponsiveContainer><BarChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
    <CartesianGrid stroke={GRID} vertical={false} />
    <XAxis dataKey="month" tick={axis} tickLine={false} axisLine={false} />
    <YAxis tick={axis} allowDecimals={false} axisLine={false} tickLine={false} />
    <Tooltip content={content} cursor={{ fill: "#ffffff0a" }} />
    {activityKeys.map((k, i) => <Bar key={k.key} dataKey={k.key} stackId="a" fill={series[k.key]} stroke={SURFACE} strokeWidth={2} maxBarSize={30} radius={i === activityKeys.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />)}
  </BarChart></ResponsiveContainer></div>
  <details className="chart-table"><summary>Monthly data table</summary><div className="overflow-x-auto"><table><thead><tr><th>Month</th><th>Commits</th><th>PRs</th><th>Issues</th><th>Reviews</th></tr></thead><tbody>{data.map(m => <tr key={m.month}><td>{m.month}</td><td>{m.commits}</td><td>{m.prs}</td><td>{m.issues}</td><td>{m.reviews}</td></tr>)}</tbody></table></div></details></>;
}

export function YearChart({ years }: { years: YearStats[] }) {
  const peak = years.reduce((a, b) => (b.total > a.total ? b : a), years[0]);
  const content = ({ active, payload }: TooltipProps<number, string>) => {
    const y = active && payload?.[0]?.payload as YearStats | undefined; if (!y) return null;
    return <TooltipCard title={String(y.year)} rows={[{ name: "Commits", value: number.format(y.commits), color: series.commits }, { name: "Pull requests", value: number.format(y.prs), color: series.prs }, { name: "Issues", value: number.format(y.issues), color: series.issues }, { name: "Reviews", value: number.format(y.reviews), color: series.reviews }, ...(y.restricted ? [{ name: "Private", value: number.format(y.restricted) }] : [])]} footer={`${number.format(y.total)} contributions`} />;
  };
  return <><div className="h-56" aria-hidden="true"><ResponsiveContainer><BarChart data={years} margin={{ left: -18, right: 4, top: 22 }}>
    <CartesianGrid stroke={GRID} vertical={false} />
    <XAxis dataKey="year" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" />
    <YAxis tick={axis} allowDecimals={false} axisLine={false} tickLine={false} tickFormatter={v => compact.format(v)} />
    <Tooltip content={content} cursor={{ fill: "#ffffff0a" }} />
    <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} label={({ x, y, width, index }: { x: number; y: number; width: number; index: number }) => years[index] === peak ? <text x={x + width / 2} y={y - 7} textAnchor="middle" fill="#e9eef8" fontSize={11}>{compact.format(peak.total)}</text> : <g />}>
      {years.map(y => <Cell key={y.year} fill={y === peak ? series.commits : "#3b4a66"} />)}
    </Bar>
  </BarChart></ResponsiveContainer></div>
  <p className="chart-note">{peak.total ? `${peak.year} was the biggest year, with ${number.format(peak.total)} contributions.` : "No public contributions recorded yet."}</p>
  <p className="sr-only">{years.map(y => `${y.year}: ${y.total}`).join(". ")}</p></>;
}

export function WeekdayChart({ days }: { days: CalendarDay[] }) {
  const data = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => ({ day, count: 0 }));
  days.forEach(d => data[new Date(d.date + "T00:00:00Z").getUTCDay()].count += d.count);
  const best = data.reduce((a, b) => (b.count > a.count ? b : a));
  const content = ({ active, payload }: TooltipProps<number, string>) => { const d = active && payload?.[0]?.payload as (typeof data)[number] | undefined; return d ? <TooltipCard title={d.day} rows={[{ name: "Contributions", value: number.format(d.count) }]} /> : null; };
  return <><div className="h-44" aria-hidden="true"><ResponsiveContainer><BarChart data={data} margin={{ left: -22, right: 4, top: 6 }}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} /><YAxis tick={axis} allowDecimals={false} axisLine={false} tickLine={false} /><Tooltip content={content} cursor={{ fill: "#ffffff0a" }} /><Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false}>{data.map(d => <Cell key={d.day} fill={d.day === best.day ? diff.added : "#3b4a66"} />)}</Bar></BarChart></ResponsiveContainer></div><p className="chart-note">{best.count ? `${best.day} is the busiest day, with ${number.format(best.count)} contributions.` : "No contributions in this calendar."}</p><p className="sr-only">{data.map(d => `${d.day}: ${d.count}`).join(". ")}</p></>;
}

export function MomentumChart({ days }: { days: CalendarDay[] }) {
  let total = 0; const data = days.map(d => ({ date: d.date, total: total += d.count })).filter((_, i) => i % 7 === 0 || i === days.length - 1);
  const content = ({ active, payload }: TooltipProps<number, string>) => { const d = active && payload?.[0]?.payload as (typeof data)[number] | undefined; return d ? <TooltipCard title={new Date(d.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })} rows={[{ name: "Running total", value: number.format(d.total) }]} /> : null; };
  return <><div className="h-44" aria-hidden="true"><ResponsiveContainer><AreaChart data={data} margin={{ left: -18, right: 8, top: 6 }}><defs><linearGradient id="momentum-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#9887ef" stopOpacity={0.35} /><stop offset="1" stopColor="#9887ef" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="date" tickFormatter={v => new Date(v + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} minTickGap={40} tick={axis} tickLine={false} axisLine={false} /><YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={v => compact.format(v)} /><Tooltip content={content} cursor={{ stroke: "#4a5570" }} /><Area dataKey="total" stroke="#9887ef" fill="url(#momentum-fill)" strokeWidth={2} isAnimationActive={false} activeDot={{ r: 4, stroke: SURFACE, strokeWidth: 2 }} /></AreaChart></ResponsiveContainer></div><p className="chart-note">{number.format(total)} contributions added up over the calendar year.</p></>;
}

export function Histogram({ buckets, color, unit }: { buckets: Bucket[]; color: string; unit: string }) {
  const content = ({ active, payload }: TooltipProps<number, string>) => { const b = active && payload?.[0]?.payload as Bucket | undefined; return b ? <TooltipCard title={`${b.label} lines changed`} rows={[{ name: unit, value: number.format(b.count), color }]} /> : null; };
  return <><div className="h-44" aria-hidden="true"><ResponsiveContainer><BarChart data={buckets} margin={{ left: -22, right: 4, top: 6 }}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={0} /><YAxis tick={axis} allowDecimals={false} axisLine={false} tickLine={false} /><Tooltip content={content} cursor={{ fill: "#ffffff0a" }} /><Bar dataKey="count" fill={color} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><p className="sr-only">{buckets.map(b => `${b.label} lines: ${b.count} ${unit.toLowerCase()}`).join(". ")}</p></>;
}

export function ImpactChart({ data }: { data: { organization: string; prs: number; changed: number }[] }) {
  if (!data.length) return <p className="empty-state">No merged public PRs outside this account yet.</p>;
  const content = ({ active, payload }: TooltipProps<number, string>) => { const d = active && payload?.[0]?.payload as (typeof data)[number] | undefined; return d ? <TooltipCard title={d.organization} rows={[{ name: "Merged PRs", value: number.format(d.prs) }, { name: "Lines changed", value: number.format(d.changed), color: "#9887ef" }]} /> : null; };
  return <><div className="h-56" aria-hidden="true"><ResponsiveContainer><BarChart data={data.slice(0, 6)} layout="vertical" margin={{ left: 5, right: 20 }}><CartesianGrid horizontal={false} stroke={GRID} /><XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={v => compact.format(v)} /><YAxis type="category" dataKey="organization" width={150} tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.length > 22 ? v.slice(0, 21) + "…" : v} /><Tooltip content={content} cursor={{ fill: "#ffffff0a" }} /><Bar dataKey="changed" fill="#9887ef" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><p className="sr-only">{data.map(d => `${d.organization}: ${d.prs} merged PRs, ${d.changed} lines changed`).join(". ")}</p></>;
}
