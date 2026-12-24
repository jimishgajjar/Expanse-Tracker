import { cn } from "@/lib/utils";

/* The app's money map as a picture: income arrives as one band and parts into streams.
   Locked, the same streams are pulled tight through a lock. Heights are kept, as in the real map. */
const STREAMS = [
  { height: 44, open: 34, tone: "fill-brand-deep-foreground/15" },
  { height: 70, open: 128, tone: "fill-flow-in/80" },
  { height: 30, open: 262, tone: "fill-brand-deep-foreground/55" },
  { height: 56, open: 356, tone: "fill-lime" },
  { height: 26, open: 492, tone: "fill-flow-in/45" },
].map((s, i, all) => ({ ...s, start: all.slice(0, i).reduce((y, p) => y + p.height, 187) }));
const WAIST = 0.16;
// Locked, the left side starts lower so the logo above it stays clear.
const LEFT_TOP = 200;

export type End = { x: number; y: number; h: number };
export function band(a: End, b: End) {
  const mid = (a.x + b.x) / 2;
  return `M${a.x} ${a.y}C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}v${b.h}C${mid} ${b.y + b.h} ${mid} ${a.y + a.h} ${a.x} ${a.y + a.h}Z`;
}

export function MoneyStream({ locked = false, stretch = false, className }: { locked?: boolean; stretch?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 800 600" preserveAspectRatio={stretch ? "none" : "xMidYMid slice"} aria-hidden focusable="false" className={cn("stream-in", className)}>
      {STREAMS.map(({ height: h, open, start, tone }) => {
        if (!locked) return <path key={open} className={tone} d={band({ x: -10, y: start, h }, { x: 810, y: open, h })} />;
        const waist = { x: 400, y: 300 + (start - 300) * WAIST, h: h * WAIST };
        return <path key={open} className={tone} d={band({ x: -10, y: LEFT_TOP + open * 0.6, h }, waist) + band(waist, { x: 810, y: open, h })} />;
      })}
      {locked && (
        <g>
          <circle cx="400" cy="300" r="74" className="fill-brand-deep" />
          <circle cx="400" cy="300" r="60" className="fill-lime" />
          <g className="fill-none stroke-lime-foreground" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M385 294v-11a15 15 0 0 1 30 0v11" />
            <rect x="376" y="294" width="48" height="35" rx="8" className="fill-lime-foreground" />
          </g>
        </g>
      )}
    </svg>
  );
}
