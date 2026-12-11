"use client";
import { Children, useState } from "react";

// Renders a long list with a dropdown to show the top few rows or all of them.
export default function RowLimit({ children, steps = [5, 10], noun, className = "" }: { children: React.ReactNode; steps?: number[]; noun: string; className?: string }) {
  const items = Children.toArray(children);
  const options = [...steps.filter(n => n < items.length), items.length];
  const [limit, setLimit] = useState(options[0]);
  return <>
    {items.length > steps[0] && <div className="row-limit"><span className="subtle">Showing {Math.min(limit, items.length)} of {items.length} {noun}</span><label><span className="sr-only">Rows to show</span><select value={limit} onChange={e => setLimit(Number(e.target.value))} className="text-input">{options.map(n => <option key={n} value={n}>{n === items.length ? `All ${n}` : `Top ${n}`}</option>)}</select></label></div>}
    <ol className={className}>{items.slice(0, limit)}</ol>
  </>;
}
