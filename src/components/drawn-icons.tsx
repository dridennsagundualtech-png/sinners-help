/**
 * Icons useAnimations has no shape for (a rosary, praying hands, a candle…), drawn on the same
 * 24px grid with the same 2px round line. Like the others they play when the button, link or
 * label around them is pressed: the lines are drawn once more. Import them from icons.tsx.
 */
import { useEffect, useRef, type ReactNode } from "react";
import type { IconProps } from "./icons";

function drawn(shape: ReactNode) {
  return function Icon({ className = "", style, ...aria }: IconProps) {
    const ref = useRef<SVGSVGElement>(null);
    useEffect(() => {
      const svg = ref.current;
      const host = svg?.closest<HTMLElement>("button, a, label, summary, [role=button]");
      if (!svg || !host) return;
      const play = () => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        svg.querySelectorAll("[pathLength]").forEach((line) =>
          line.animate(
            [
              { strokeDasharray: "1 1", strokeDashoffset: 1 },
              { strokeDasharray: "1 1", strokeDashoffset: 0 },
            ],
            { duration: 450, easing: "ease-out" },
          ),
        );
      };
      host.addEventListener("pointerdown", play);
      return () => host.removeEventListener("pointerdown", play);
    }, []);
    const sized = /(^|\s)(size|w|h)-/.test(className);
    return (
      <svg
        ref={ref}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`inline-block shrink-0 align-middle ${sized ? "" : "size-6"} ${className}`}
        style={style}
        {...aria}
      >
        {shape}
      </svg>
    );
  };
}
const line = (d: string) => <path key={d} d={d} pathLength={1} />;

const BEADS = [-60, -20, 20, 60, 100, 140, 180, 220, 260].filter((a) => a !== 100);
/** Beads on a loop, with the crucifix hanging from it. */
export const RosaryIcon = drawn(
  <>
    {BEADS.map((a) => {
      const r = ((a - 10) * Math.PI) / 180;
      return (
        <circle
          key={a}
          cx={(12 + 6.6 * Math.cos(r)).toFixed(2)}
          cy={(8 + 6.2 * Math.sin(r)).toFixed(2)}
          r={1.35}
          fill="currentColor"
          stroke="none"
        />
      );
    })}
    {line("M12 14.2V23")}
    {line("M9 17.4h6")}
  </>,
);
/** Two hands joined, pointing up, with their cuffs. */
export const PrayingHands = drawn(
  <>
    {line("M12 4.4V16.6")}
    {line("M12 4.4C12 1.6 9 1.6 8.6 4.4L7.6 11.4 3 16l4.6 5L12 16.6")}
    {line("M12 4.4C12 1.6 15 1.6 15.4 4.4L16.4 11.4 21 16l-4.6 5L12 16.6")}
  </>,
);
/** What is said to God in Confession: a word, under the cross. */
export const ConfessionIcon = drawn(
  <>
    {line(
      "M21 11.5a8 8 0 0 1-8.5 8 9.6 9.6 0 0 1-3.7-.8L3.5 20.5 5 15.6a7.6 7.6 0 0 1-1-3.9A8.3 8.3 0 0 1 12.5 3.5a8.2 8.2 0 0 1 8.5 8z",
    )}
    {line("M12.5 7.5v8")}
    {line("M9.8 10.2h5.4")}
  </>,
);
/** A candle lit for someone. */
export const Candle = drawn(
  <>
    {line("M12 2.2c2 2.1 2.6 3.2 2.6 4.4a2.6 2.6 0 0 1-5.2 0c0-1.2.6-2.3 2.6-4.4z")}
    {line("M12 9.4V12")}
    {line("M8 21.5V12h8v9.5")}
    {line("M5 21.5h14")}
  </>,
);
export const Checklist = drawn(
  <>
    {line("M3 6.2l1.6 1.6L7.6 4.6")}
    {line("M3 16.6l1.6 1.6 3-3.2")}
    {line("M12 6.4h9")}
    {line("M12 17h9")}
  </>,
);
export const Smartphone = drawn(
  <>
    {line("M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z")}
    {line("M11 18h2")}
  </>,
);
export const Tick = drawn(line("M5 12.5l4.6 4.6L19 7.3"));
export const CalendarIcon = drawn(
  <>
    {line("M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z")}
    {line("M8 2.5v4")}
    {line("M16 2.5v4")}
    {line("M3 10.5h18")}
  </>,
);
