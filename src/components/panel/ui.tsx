"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function Group({ label, children, aside }: { label: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="grid gap-3 border-b border-line px-4 py-4 last:border-b-0" aria-label={label}>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h2 className="text-[13px] font-medium text-fg">{label}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Label on the left, control on the right: the inspector's basic row. */
export function Row({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="grid grid-cols-[108px_minmax(0,1fr)] items-center gap-3 text-[13px]">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-muted">{label}</label>
      ) : (
        <span className="text-muted">{label}</span>
      )}
      {children}
    </div>
  );
}

/** Recessed track of mutually exclusive options; the active one is raised. */
export function Segmented({ children, cols }: { children: ReactNode; cols?: number }) {
  return (
    <div
      className={`rounded-lg bg-panel-2 p-0.5 ${cols ? "grid gap-0.5" : "flex gap-0.5"}`}
      style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}
    >
      {children}
    </div>
  );
}

export function SegButton({
  pressed,
  onClick,
  children,
  title,
}: {
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      title={title}
      onClick={onClick}
      className={`ctl min-w-0 flex-1 cursor-pointer rounded-md px-2 text-[12.5px] leading-tight font-medium transition-colors ${
        pressed
          ? "bg-raised text-fg shadow-[0_1px_2px_rgb(0_0_0/0.35),inset_0_1px_0_rgb(255_255_255/0.05)]"
          : "text-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

export function Btn({
  onClick,
  children,
  label,
  primary,
  disabled,
}: {
  onClick: () => void;
  children: ReactNode;
  label?: string;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`ctl w-full cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors disabled:cursor-wait disabled:opacity-60 ${
        primary
          ? "bg-fg text-bg hover:bg-white"
          : "bg-raised text-fg hover:bg-line-2"
      }`}
    >
      {children}
    </button>
  );
}

const TICKS = 22;
const PILL_MIN = 16; // px, the pill never shrinks below its thumb

/**
 * Tick-track slider: a row of thin ticks, a light pill that grows from the left to the
 * thumb, and a value chip plus halo while dragging. A transparent native range input
 * sits on top, so pointer drag, keyboard arrows, focus and aria all stay native.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      setW(e.contentRect.width);
      // animate only after the first measure, so pills don't grow in on load
      requestAnimationFrame(() => setReady(true));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    const end = () => setActive(false);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [active]);

  const pct = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  const pillW = PILL_MIN + pct * Math.max(0, w - PILL_MIN);
  const gap = w / (TICKS - 1);
  const text = format(value);

  return (
    <div className="grid grid-cols-[108px_minmax(0,1fr)_52px] items-center gap-3 py-1 text-[13px]">
      <span className="text-muted" id={`sl-${label}`}>{label}</span>
      <div ref={trackRef} className="relative h-5">
        <input
          type="range"
          aria-labelledby={`sl-${label}`}
          aria-valuetext={text}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onPointerDown={() => setActive(true)}
          className="tick-range peer absolute inset-0 z-10 m-0 h-full w-full cursor-grab opacity-0 active:cursor-grabbing"
        />
        {/* ticks */}
        <div aria-hidden="true" className="absolute inset-0 flex items-center justify-between">
          {Array.from({ length: TICKS }, (_, i) => {
            const ahead = (i * gap - pillW) / gap; // ticks just past the pill rise a little
            const lift = active && ahead > -0.5 && ahead < 3 ? 1 + 0.3 * (1 - Math.max(0, ahead) / 3) : 1;
            return (
              <i
                key={i}
                className="block h-3 w-[2px] rounded-full bg-line-2 transition-transform duration-200 ease-out"
                style={{ transform: `scaleY(${lift})` }}
              />
            );
          })}
        </div>
        {/* pill */}
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 rounded-md bg-gradient-to-r from-fg/65 to-fg ${ready ? "transition-[width,box-shadow]" : ""} duration-200 ease-[cubic-bezier(.34,1.4,.64,1)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg ${
            active ? "shadow-[0_0_0_2px_rgb(237_237_238/0.18),0_0_10px_rgb(237_237_238/0.22)]" : ""
          }`}
          style={{ width: pillW }}
        >
          <span
            className={`absolute top-1/2 right-[15px] -translate-y-1/2 rounded bg-bg/15 px-1 py-px font-mono text-[10px] leading-none font-medium whitespace-nowrap text-bg tabular-nums transition-opacity duration-150 ${
              active && pillW > 56 ? "opacity-100" : "opacity-0"
            }`}
          >
            {text}
          </span>
          <i className="absolute top-1/2 right-[6px] block h-2.5 w-[2px] -translate-y-1/2 rounded-full bg-bg" />
        </div>
      </div>
      <output className="grid h-7 place-items-center rounded-md bg-panel-2 font-mono text-xs tabular-nums text-fg">{text}</output>
    </div>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="ctl flex cursor-pointer items-center gap-2 text-[13px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Recessed field: inputs and selects. */
export const fieldCls =
  "ctl w-full min-w-0 rounded-md border border-transparent bg-panel-2 px-2.5 text-[13px] text-fg placeholder:text-muted hover:border-line focus-visible:border-fg/40 focus-visible:outline-none";
export const selectCls = `${fieldCls} cursor-pointer`;
