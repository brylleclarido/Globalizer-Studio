"use client";

import type { ReactNode } from "react";

export function Group({ label, children, aside }: { label: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="grid gap-2.5" aria-label={label}>
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-fg">{label}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Tight row of mutually exclusive options. */
export function Segmented({ children, cols }: { children: ReactNode; cols?: number }) {
  return (
    <div
      className={cols ? "grid gap-1 rounded-lg bg-panel-2 p-1" : "flex gap-1 rounded-lg bg-panel-2 p-1"}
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
        pressed ? "bg-fg text-bg" : "text-muted hover:bg-line hover:text-fg"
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
      className={`ctl w-full cursor-pointer rounded-lg px-3 text-[13px] font-medium transition-colors disabled:cursor-wait disabled:opacity-60 ${
        primary
          ? "bg-fg text-bg hover:bg-white"
          : "border border-line bg-panel-2 text-fg hover:border-line-2"
      }`}
    >
      {children}
    </button>
  );
}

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
  return (
    <label className="grid grid-cols-[104px_minmax(0,1fr)_44px] items-center gap-3 text-[13px]">
      <span className="text-muted">{label}</span>
      <input type="range" className="ctl" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
      <output className="text-right font-mono text-xs tabular-nums text-fg">{format(value)}</output>
    </label>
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

export const selectCls =
  "ctl w-full cursor-pointer rounded-lg border border-line bg-panel-2 px-2.5 text-[13px] text-fg hover:border-line-2";
