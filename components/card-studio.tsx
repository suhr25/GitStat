"use client";
import { useEffect, useMemo, useState } from "react";
import type { GitHubDashboard } from "@/lib/github";
import { CHART_OPTIONS, DEFAULT_CARD, MAX_STATS, STAT_OPTIONS, cardQuery, cardThemes, renderCard, type CardOptions, type CardTheme, type StatKey } from "@/lib/card";

// GitHub fetches README images from its own servers, so links must use a public address.
const LOCAL_HOST = /^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i;
const ACCENTS = ["#b0eb54", "#6ff2c8", "#3ee0f0", "#7c9cff", "#c084fc", "#ff7aa8", "#ffb547", "#f47067"];

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return <fieldset className="studio-group"><legend>{title}{hint && <span>{hint}</span>}</legend>{children}</fieldset>;
}
function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="switch"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} /><span aria-hidden="true" />{label}</label>;
}

export default function CardStudio({ data }: { data: GitHubDashboard }) {
  const [o, setO] = useState<CardOptions>(DEFAULT_CARD);
  const [stage, setStage] = useState<"dark" | "light">("dark");
  const [format, setFormat] = useState<"markdown" | "html">("markdown");
  const [origin, setOrigin] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const set = <K extends keyof CardOptions>(key: K, value: CardOptions[K]) => { setO(prev => ({ ...prev, [key]: value })); setStatus(""); };

  const query = cardQuery(o);
  const site = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/$/, "");
  const local = LOCAL_HOST.test(site);
  const imageUrl = `${site}/api/card/${data.login}${query}`;
  const snippet = format === "markdown"
    ? `[![${data.login}'s GitHub stats](${imageUrl})](${site}/${data.login})`
    : `<a href="${site}/${data.login}"><img src="${imageUrl}" alt="${data.login}'s GitHub stats" width="720" /></a>`;
  const svg = useMemo(() => renderCard(data, o, { avatarHref: data.avatarUrl }), [data, o]);

  function toggleStat(key: StatKey) {
    const has = o.stats.includes(key);
    if (!has && o.stats.length >= MAX_STATS) { setStatus(`A card holds up to ${MAX_STATS} stats. Remove one to add another.`); return; }
    // Keep the order of the option list so the card layout stays predictable.
    set("stats", STAT_OPTIONS.map(s => s.key).filter(k => k === key ? !has : o.stats.includes(k)));
  }
  async function copy() {
    try { await navigator.clipboard.writeText(snippet); setStatus(`${format === "markdown" ? "Markdown" : "HTML"} copied. Paste it into your profile README.md.`); }
    catch { setStatus("Copying is blocked in this browser. Select the code below and copy it."); }
  }
  async function download() {
    let content = svg;
    try { const r = await fetch(`/api/card/${data.login}${query}`); if (r.ok) content = await r.text(); } catch { /* keep the preview version */ }
    const url = URL.createObjectURL(new Blob([content], { type: "image/svg+xml" }));
    const a = document.createElement("a"); a.href = url; a.download = `gitstat-${data.login}.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("SVG downloaded. It is a snapshot and will not update.");
  }

  return <section id="card-studio" className="panel studio">
    <div className="section-heading"><div><h2>README card</h2><p className="section-note">Design a stats card for your GitHub profile. Every choice is saved in the image link, so the card in your README matches this preview and refreshes hourly.</p></div><button className="button-quiet" onClick={() => { setO(DEFAULT_CARD); setStatus("Card reset to the defaults."); }}>Reset</button></div>
    <div className="studio-grid">
      <div className="studio-controls">
        <Group title="Theme">
          <div className="theme-grid">{(Object.keys(cardThemes) as CardTheme[]).map(key => { const t = cardThemes[key]; return <button key={key} aria-pressed={o.theme === key} onClick={() => set("theme", key)} className="theme-tile" style={{ background: `linear-gradient(135deg, ${t.bg[0]}, ${t.bg[1]})`, color: t.text, borderColor: o.theme === key ? (o.accent ?? t.accent) : t.border }}><span className="theme-dots"><i style={{ background: t.accent }} /><i style={{ background: t.accent2 }} /></span>{t.label}</button>; })}</div>
        </Group>
        <Group title="Accent color" hint={o.accent ? "Custom" : "From theme"}>
          <div className="accent-row">
            <button className={`accent-swatch ${o.accent ? "" : "on"}`} onClick={() => set("accent", null)} aria-pressed={!o.accent} title="Use the theme's accent" style={{ background: cardThemes[o.theme].accent }}><span className="sr-only">Theme accent</span></button>
            <span className="accent-divider" aria-hidden="true" />
            {ACCENTS.map(c => <button key={c} className={`accent-swatch ${o.accent === c ? "on" : ""}`} style={{ background: c }} onClick={() => set("accent", c)} aria-pressed={o.accent === c} title={c}><span className="sr-only">Accent {c}</span></button>)}
            <label className="accent-custom" title="Pick any color"><input type="color" value={o.accent ?? cardThemes[o.theme].accent} onChange={e => set("accent", e.target.value)} /><span className="sr-only">Custom accent color</span></label>
          </div>
        </Group>
        <Group title="Stats" hint={`${o.stats.length} of ${MAX_STATS} selected`}>
          <div className="chip-row">{STAT_OPTIONS.map(s => <button key={s.key} className={`chip ${o.stats.includes(s.key) ? "on" : ""}`} aria-pressed={o.stats.includes(s.key)} onClick={() => toggleStat(s.key)}>{s.label}</button>)}</div>
        </Group>
        <Group title="Chart">
          <div className="segmented wide" role="group" aria-label="Chart">{CHART_OPTIONS.map(c => <button key={c.key} aria-pressed={o.chart === c.key} onClick={() => set("chart", c.key)}>{c.label}</button>)}</div>
        </Group>
        <Group title="Details">
          <div className="switch-row"><Switch label="Avatar" checked={o.avatar} onChange={v => set("avatar", v)} /><Switch label="Languages" checked={o.languages} onChange={v => set("languages", v)} /><Switch label="Animation" checked={o.animate} onChange={v => set("animate", v)} /></div>
          <label className="mt-4 block"><span className="field-label">Tagline</span><input className="text-input mt-2 w-full" value={o.title} maxLength={40} placeholder="For example: Full-stack developer" onChange={e => set("title", e.target.value)} /></label>
        </Group>
      </div>

      <div className="studio-output">
        <div className="studio-stage-head"><span className="field-label">Preview</span><div className="segmented" role="group" aria-label="Preview background"><button aria-pressed={stage === "dark"} onClick={() => setStage("dark")}>Dark README</button><button aria-pressed={stage === "light"} onClick={() => setStage("light")}>Light README</button></div></div>
        <div className={`card-stage ${stage}`} dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="studio-code">
          <div className="studio-code-head"><div className="segmented" role="group" aria-label="Code format"><button aria-pressed={format === "markdown"} onClick={() => setFormat("markdown")}>Markdown</button><button aria-pressed={format === "html"} onClick={() => setFormat("html")}>HTML</button></div><a href={imageUrl || "#"} target="_blank" rel="noreferrer" className="text-xs subtle hover:text-lime-300">Open image</a></div>
          {local && <p className="studio-warning" role="note">This link uses <strong>{site.replace(/^https?:\/\//, "")}</strong>, which only works on this computer, so GitHub will show a broken image. Copy the code from your deployed site instead, or set <code>NEXT_PUBLIC_SITE_URL</code> to your public address.</p>}
          <textarea aria-label={`${format === "markdown" ? "Markdown" : "HTML"} for your README`} value={snippet} readOnly onFocus={e => e.target.select()} className="code-input" rows={3} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><button className="button-primary" onClick={copy}>Copy {format === "markdown" ? "Markdown" : "HTML"}</button><button className="button-secondary" onClick={download}>Download SVG</button><p className="text-xs text-lime-300 ml-1" role="status">{status}</p></div>
      </div>
    </div>
  </section>;
}
