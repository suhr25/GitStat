"use client";
import { useEffect, useState } from "react";

const SECTIONS = [["overview", "Overview"], ["code", "Code"], ["consistency", "Consistency"], ["projects", "Repositories"], ["collaboration", "Open source"], ["card-studio", "README card"]] as const;

// Sticky section links that mark the section currently in view.
export default function SectionNav() {
  const [active, setActive] = useState<string>("");
  useEffect(() => {
    // Look sections up on every pass: streamed rendering can replace the elements after mount.
    const update = () => { let current = ""; for (const [id] of SECTIONS) { const n = document.getElementById(id); if (n?.isConnected && n.getBoundingClientRect().top < 140) current = id; } setActive(current); };
    update(); window.addEventListener("scroll", update, { passive: true }); return () => window.removeEventListener("scroll", update);
  }, []);
  return <nav className="section-nav" aria-label="Dashboard sections">{SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className={active === id ? "active" : ""} aria-current={active === id ? "location" : undefined}>{label}</a>)}<span className="ml-auto hidden sm:block subtle text-xs">Public data, refreshed hourly</span></nav>;
}
