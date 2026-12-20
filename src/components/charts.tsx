"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { fmtDay } from "@/lib/dates";
import { rupees, shortRupees } from "@/lib/money";

type Point = { day: string; value: number };

/** Round steps for the side scale, so the labels are easy to read. */
function scale(max: number, whole: boolean) {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  if (whole) step = Math.max(1, Math.ceil(step));
  const n = Math.ceil(max / step);
  return { top: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
}

/** One measure over time. Line for money, bars for counts. Works with mouse, touch and arrow keys. */
export function TrendChart({ data, money, label, height = 220 }: { data: Point[]; money?: boolean; label: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  const fill = useId();
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { l: money ? 52 : 34, r: 22, t: 14, b: 28 };
  const w = Math.max(120, width - pad.l - pad.r), h = height - pad.t - pad.b;
  const { top, ticks } = scale(Math.max(0, ...data.map((d) => d.value)), !money);
  const band = w / data.length;
  const x = (i: number) => pad.l + band * (i + 0.5);
  const y = (v: number) => pad.t + h - (Math.max(0, v) / top) * h;
  const show = (v: number) => (money ? rupees(v) : `${v} ${v === 1 ? "order" : "orders"}`);
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(w / 78))));
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join("");
  const bar = Math.max(2, Math.min(22, band - 2));
  const total = data.reduce((a, d) => a + d.value, 0);

  const find = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    setAt(Math.min(data.length - 1, Math.max(0, Math.floor((clientX - r.left - pad.l) / band))));
  };
  const keys = (e: KeyboardEvent) => {
    const go = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (go) { e.preventDefault(); setAt((v) => Math.min(data.length - 1, Math.max(0, (v ?? (go > 0 ? -1 : data.length)) + go))); }
    if (e.key === "Escape") setAt(null);
  };
  const now = at === null ? null : data[at];

  return (
    <figure className="min-w-0">
      <div ref={box} className="relative touch-pan-y rounded-lg" tabIndex={0} role="group" aria-label={`${label}. Total ${show(total)}. Use the arrow keys to read each day.`} onKeyDown={keys} onBlur={() => setAt(null)}
        onPointerMove={(e) => find(e.clientX)} onPointerDown={(e) => find(e.clientX)} onPointerLeave={() => setAt(null)}>
        <svg width={width} height={height} aria-hidden="true" className="block max-w-full">
          <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--neel)" stopOpacity="0.22" /><stop offset="1" stopColor="var(--neel)" stopOpacity="0.02" /></linearGradient></defs>
          {ticks.map((t) => <g key={t}><line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="13" fill="var(--ink-2)" className="num">{money ? shortRupees(t) : t}</text></g>)}
          {data.map((d, i) => (data.length - 1 - i) % every === 0 && <text key={d.day} x={x(i)} y={height - 8} textAnchor="middle" fontSize="13" fill="var(--ink-2)">{fmtDay(d.day).split(", ")[1]}</text>)}
          {money ? (
            <>
              <path d={`${line}L${x(data.length - 1).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z`} fill={`url(#${fill})`} />
              <path d={line} fill="none" stroke="var(--neel)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            </>
          ) : data.map((d, i) => {
            const t = y(d.value), hgt = y(0) - t, r = Math.min(4, bar / 2, hgt);
            return hgt > 0 && <path key={d.day} d={`M${x(i) - bar / 2} ${y(0)}V${t + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z`} fill="var(--neel)" opacity={at === null || at === i ? 1 : 0.45} />;
          })}
          {at !== null && money && <g><line x1={x(at)} x2={x(at)} y1={pad.t} y2={y(0)} stroke="var(--line-strong)" /><circle cx={x(at)} cy={y(data[at].value)} r="5" fill="var(--neel)" stroke="var(--sheet)" strokeWidth="2" /></g>}
        </svg>
        {now && (
          <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-ink px-3 py-1.5 text-center whitespace-nowrap text-linen shadow-lift" style={{ left: Math.min(width - 62, Math.max(62, x(at!))) }}>
            <span className="num block font-semibold">{show(now.value)}</span><span className="narrow block opacity-80">{fmtDay(now.day)}</span>
          </div>
        )}
        <p className="sr-only" aria-live="polite">{now && `${fmtDay(now.day)}: ${show(now.value)}`}</p>
      </div>
      <details className="no-print mt-1">
        <summary className="inline-flex min-h-9 items-center text-[0.95rem] text-neel-text hover:underline">See as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label={`${label}, as a table`}>
          <table className="w-full text-left"><thead className="sticky top-0 bg-sheet-2"><tr><th scope="col" className="px-3 py-1.5 font-medium">Day</th><th scope="col" className="px-3 py-1.5 text-right font-medium">{label}</th></tr></thead>
            <tbody className="divide-y divide-line">{[...data].reverse().map((d) => <tr key={d.day}><td className="px-3 py-1.5">{fmtDay(d.day)}</td><td className="num px-3 py-1.5 text-right">{money ? rupees(d.value) : d.value}</td></tr>)}</tbody></table>
        </div>
      </details>
    </figure>
  );
}

/** Ranked amounts. The number is always written, so the bar is never the only way to read it. */
export function BarList({ rows, empty }: { rows: { label: ReactNode; value: number; text: string; note?: string }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-4 text-ink-2">{empty}</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate">{r.label}</span><span className="num shrink-0 font-medium">{r.text}{r.note && <span className="font-normal text-ink-2"> {r.note}</span>}</span></div>
          <div className="mt-1 h-2 rounded-r bg-sheet-2"><div className="h-full rounded-r bg-neel" style={{ width: `${Math.max(1, (Math.max(0, r.value) / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
