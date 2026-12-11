"use client";
import { useState } from "react";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

// Commits by weekday and hour (UTC). Dot area is proportional to the commit count.
export default function Punchcard({ grid }: { grid: number[][] }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const total = grid.flat().reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...grid.flat());
  if (!total) return <p className="empty-state">No commits in the analyzed repositories this year.</p>;
  let best = { d: 0, h: 0 }; grid.forEach((row, d) => row.forEach((v, h) => { if (v > grid[best.d][best.h]) best = { d, h }; }));
  const night = grid.reduce((n, row) => n + row.slice(0, 6).reduce((a, b) => a + b, 0) + row.slice(22).reduce((a, b) => a + b, 0), 0);
  const weekend = grid[0].reduce((a, b) => a + b, 0) + grid[6].reduce((a, b) => a + b, 0);
  const shown = hover ?? best;
  const value = grid[shown.d][shown.h];
  return <div>
    <p className="punch-readout" aria-live="polite"><strong>{DAYS[shown.d]} {hourLabel(shown.h)}–{hourLabel((shown.h + 1) % 24)}</strong> <span className="subtle">{value} {value === 1 ? "commit" : "commits"}{hover ? "" : ", the busiest hour"}</span></p>
    <div className="overflow-x-auto"><div className="punchcard" onMouseLeave={() => setHover(null)} aria-hidden="true">
      {grid.map((row, d) => <div className="punch-row" key={d}><span className="punch-day">{DAYS[d]}</span>{row.map((v, h) => {
        const size = v ? 5 + Math.sqrt(v / max) * 19 : 3;
        const on = hover?.d === d && hover?.h === h;
        return <span key={h} className="punch-cell" onMouseEnter={() => setHover({ d, h })}><span className="punch-dot" style={{ width: size, height: size, background: v ? "#b0eb54" : "#2a3242", opacity: v ? 0.45 + 0.55 * Math.sqrt(v / max) : 1, outline: on ? "2px solid #e9eef8" : undefined }} /></span>;
      })}</div>)}
      <div className="punch-row"><span className="punch-day" />{Array.from({ length: 24 }, (_, h) => <span key={h} className="punch-hour">{h % 3 === 0 ? h : ""}</span>)}</div>
    </div></div>
    <div className="punch-facts"><span><strong>{Math.round(night / total * 100)}%</strong> between 22:00 and 06:00</span><span><strong>{Math.round(weekend / total * 100)}%</strong> on weekends</span><span className="subtle">Hours in UTC</span></div>
    <details className="chart-table"><summary>Commits by day table</summary><div className="overflow-x-auto"><table><thead><tr><th>Day</th><th>Commits</th><th>Busiest hour</th></tr></thead><tbody>{grid.map((row, d) => { const h = row.indexOf(Math.max(...row)); return <tr key={d}><td>{DAYS[d]}</td><td>{row.reduce((a, b) => a + b, 0)}</td><td>{row[h] ? hourLabel(h) : "-"}</td></tr>; })}</tbody></table></div></details>
  </div>;
}
