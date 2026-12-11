import type { CalendarDay } from "@/lib/github";
export { streaks } from "@/lib/stats";
const colors = ["#222936", "#344d27", "#56852d", "#8abb3a", "#b0eb54"];
export default function Heatmap({ days }: { days: CalendarDay[] }) {
  if (!days.length) return <p className="empty-state">No contribution calendar available.</p>;
  const offset = new Date(days[0].date + "T00:00:00Z").getUTCDay();
  const cells: (CalendarDay | null)[] = [...Array<null>(offset).fill(null), ...days];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_,i) => cells.slice(i*7, i*7+7));
  // A month is labeled once, on the week that contains its 1st day.
  const labels = weeks.map(week => { const first = week.find(d => d && d.date.endsWith("-01")); return first ? new Date(first.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) : ""; });
  return <div className="overflow-x-auto pb-2" aria-label="Daily contributions for the last 12 months"><div className="min-w-[750px]"><div className="flex gap-[4px]">{weeks.map((week,wi) => <div key={wi} className="flex-1 min-w-0"><div className="h-6 text-[10px] subtle whitespace-nowrap">{labels[wi]}</div><div className="flex flex-col gap-[4px]">{week.map((day,di) => day ? <div key={day.date} title={`${day.date}: ${day.count} contributions`} role="img" aria-label={`${day.date}: ${day.count} contributions`} className="aspect-square w-full rounded-[2px]" style={{ background: colors[day.level] || colors[0] }} /> : <div key={di} className="aspect-square w-full" />)}</div></div>)}</div></div></div>;
}
