import type { ReactNode } from "react";

/** Garment care symbols, drawn the way they are printed on a clothes label. */
const SHAPES: Record<string, ReactNode> = {
  tub: <><path d="M3 8l2 11h14l2-11" /><path className="wave" d="M3 8c2 0 2 1.6 4 1.6S9 8 11 8s2 1.6 4 1.6S17 8 19 8h2" /></>,
  iron: <><path d="M3 18h18v-4a5 5 0 0 0-5-5H8.5C5.5 9 3 13 3 18z" /><path d="M8 5h8a3 3 0 0 1 3 3v1.8" /><path d="M11.5 14h.01M15 14h.01" /></>,
  circle: <><circle cx="12" cy="12" r="8.5" /><path d="M10 16V8h2.6a2.4 2.4 0 0 1 0 4.8H10" /></>,
  home: <><path d="M3 18v-6h18v6" /><path d="M5 12V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4" /><path d="M3 15.5h18M7.5 12v-2.5h9V12" /></>,
  tag: <><path d="M7 4h10l2 3v13H5V7z" /><circle cx="12" cy="8" r="1.3" /><path d="M9 13h6M9 16.5h4" /></>,
  scooter: <><circle cx="6" cy="17.5" r="2.5" /><circle cx="18" cy="17.5" r="2.5" /><path d="M8.5 17.5h7C15.5 13 17 11.5 17.5 11L15.5 5H13M4 13.5h7.5v4M4 13.5V9h5v4.5" /></>,
  bag: <><path d="M6 9c-2 4-2.5 7.500-1.500 11h15c1-3.500.5-7-1.500-11z" /><path d="M6 9c2.500-1 4-2.500 4.500-5h3c.5 2.500 2 4 4.500 5" /><path d="M8.500 9h7" /></>,
  hanger: <><path d="M12 9.500V8.300c1.200-.4 2-1.200 2-2.300a2 2 0 0 0-4 0" /><path d="M12 9.500 3 16c-.9.700-.4 2 .7 2h16.600c1.100 0 1.600-1.300.7-2z" /></>,
  door: <><path d="M6 20V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15M3.500 20h17" /><path d="M14.500 12v1" /></>,
  done: <><path d="M3 8l2 11h14l2-11H3z" /><path className="draw" d="M8.500 13l2.500 2.500L15.500 11" /></>,
  cross: <><path d="M3 8l2 11h14l2-11H3z" /><path d="M4 4l16 16M20 4 4 20" /></>,
  shoe: <><path d="M3 17v-7c2 1.500 4.500 1.500 6-.5L15 14c2.500.5 6 .7 6 3v1.500H3z" /><path d="M3 15.800h18M10.500 11.500 9 13M12.800 13l-1.500 1.500" /></>,
  shirt: <path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-.8 1.500-2 2.200-4 2.200S8.800 5.500 8 4z" />,
};
export const CARE_NAMES: [string, string][] = [["tub", "Wash tub"], ["iron", "Iron"], ["circle", "Dry clean"], ["home", "Bed and home"], ["shoe", "Shoes"], ["shirt", "Clothes"], ["hanger", "Hanger"], ["bag", "Laundry bag"]];

export function Care({ name, className = "size-6", moving }: { name: string; className?: string; moving?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${className} shrink-0 ${moving ? "[&_.wave]:animate-[tub_1.6s_ease-in-out_infinite]" : ""}`}>
      {SHAPES[name] ?? SHAPES.tag}
    </svg>
  );
}

export function Logo({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-t-xl rounded-b-[5px] bg-neel text-on-neel"><Care name="tub" className="size-5.5" /></span>
      <span className="wide truncate text-lg font-semibold">{name}</span>
    </span>
  );
}

/** The signature piece. Used for one important thing on a page, never for every card. */
export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`tag px-6 pt-5 pb-7 sm:px-8 ${className}`}>
      <div className="tag-hole relative mx-auto mb-4" aria-hidden="true" />
      <div className="relative">{children}</div>
    </div>
  );
}
