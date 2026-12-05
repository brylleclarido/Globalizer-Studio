"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";

/* ---------- color math ---------- */
type HSV = { h: number; s: number; v: number }; // h 0-360, s/v 0-1

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const isHex = (v: string) => /^#?[0-9a-f]{6}$/i.test(v.trim());
const normHex = (v: string) => "#" + v.trim().replace(/^#/, "").toLowerCase();

function hexToHsv(hex: string): HSV {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}
function hsvToHex({ h, s, v }: HSV): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return "#" + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}

/* ---------- tile: swatch, name and hex in one button; opens the picker ---------- */
export function ColorTile({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div ref={wrap} className="min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-label={`Edit ${label} color, ${value.toUpperCase()}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`ctl flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md border bg-panel-2 px-2 py-1.5 text-left text-[13px] transition-colors ${
          open ? "border-fg/45" : "border-transparent hover:border-line"
        }`}
      >
        <span
          aria-hidden="true"
          className="size-5 flex-none rounded-[5px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)]"
          style={{ background: value }}
        />
        <span className="grid min-w-0 leading-tight">
          <span className="truncate text-fg">{label}</span>
          <small className="font-mono text-[11px] text-muted">{value.replace("#", "").toUpperCase()}</small>
        </span>
      </button>
      {open && (
        <ColorPopover
          anchor={wrap}
          label={label}
          value={value}
          onChange={onChange}
          onClose={(refocus) => {
            setOpen(false);
            if (refocus) trigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}

/* ---------- popover ---------- */
type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

function ColorPopover({
  anchor,
  label,
  value,
  onChange,
  onClose,
}: {
  anchor: React.RefObject<HTMLDivElement | null>;
  label: string;
  value: string;
  onChange: (hex: string) => void;
  onClose: (refocus: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const sv = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  // keep hue locally so it doesn't snap to 0 on greys
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(value));
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const lastOut = useRef(value);
  const [dropper] = useState(() => (typeof window !== "undefined" && "EyeDropper" in window ? (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper : null));

  // follow outside changes (Randomize, presets, the hex field)
  useEffect(() => {
    if (value !== lastOut.current) {
      lastOut.current = value;
      queueMicrotask(() => setHsv((p) => {
        const n = hexToHsv(value);
        return n.s === 0 || n.v === 0 ? { ...n, h: p.h } : n;
      }));
    }
  }, [value]);

  const emit = useCallback(
    (next: HSV) => {
      setHsv(next);
      const hex = hsvToHex(next);
      lastOut.current = hex;
      onChange(hex);
    },
    [onChange],
  );

  // place to the left of the panel, top-aligned with the field, kept on screen
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const b = box.current?.getBoundingClientRect();
      if (!a || !b) return;
      const panel = anchor.current?.closest("aside")?.getBoundingClientRect();
      let left = (panel?.left ?? a.left) - b.width - 12;
      let top = a.top - 8;
      if (left < 8) { left = Math.max(8, a.left); top = a.bottom + 8; }
      top = Math.min(Math.max(8, top), window.innerHeight - b.height - 8);
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
    };
  }, [anchor]);

  useEffect(() => {
    sv.current?.focus({ preventScroll: true });
    const down = (e: globalThis.PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !anchor.current?.contains(t)) onClose(false);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [anchor, onClose]);

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    emit({ h: hsv.h, s: clamp((e.clientX - r.left) / r.width), v: clamp(1 - (e.clientY - r.top) / r.height) });
  };

  const svKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const st = e.shiftKey ? 0.1 : 0.01;
    const m: Record<string, [number, number]> = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] };
    if (!m[e.key]) return;
    e.preventDefault();
    emit({ h: hsv.h, s: clamp(hsv.s + m[e.key][0]), v: clamp(hsv.v + m[e.key][1]) });
  };

  const commitHex = () => {
    if (hexDraft !== null && isHex(hexDraft)) {
      const hex = normHex(hexDraft);
      setHsv(hexToHsv(hex));
      lastOut.current = hex;
      onChange(hex);
    }
    setHexDraft(null);
  };

  const pick = async () => {
    if (!dropper) return;
    try {
      const { sRGBHex } = await new dropper().open();
      if (isHex(sRGBHex)) {
        const hex = normHex(sRGBHex);
        setHsv(hexToHsv(hex));
        lastOut.current = hex;
        onChange(hex);
      }
    } catch {
      /* cancelled */
    }
  };

  const hueHex = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={`${label} color`}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose(true);
        }
      }}
      className="fixed z-50 grid w-[248px] grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line bg-panel p-3 shadow-[0_18px_48px_rgb(0_0_0/0.55)]"
      style={pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}
    >
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[13px] font-medium text-fg">{label}</span>
        <button
          type="button"
          onClick={() => onClose(true)}
          aria-label="Close"
          className="grid size-6 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised hover:text-fg"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
        </button>
      </div>

      {/* saturation / brightness */}
      <div
        ref={sv}
        tabIndex={0}
        role="slider"
        aria-label="Saturation and brightness"
        aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
        aria-valuenow={Math.round(hsv.s * 100)}
        onKeyDown={svKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => e.buttons & 1 && fromPointer(e)}
        className="relative aspect-square w-full cursor-crosshair touch-none rounded-lg focus-visible:outline-offset-2"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hueHex})`,
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35),0_1px_4px_rgb(0_0_0/0.4)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hsvToHex(hsv) }}
        />
      </div>

      {/* eyedropper + hue */}
      <div className="flex items-center gap-2">
        {dropper && (
          <button
            type="button"
            onClick={pick}
            aria-label="Pick a color from the screen"
            title="Pick from screen"
            className="grid size-8 flex-none cursor-pointer place-items-center rounded-md bg-raised text-fg hover:bg-line-2"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10.2 2.6a1.9 1.9 0 0 1 2.7 2.7l-1.5 1.5l.8.8l-1 1l-.8-.8l-5.1 5.1H3.1v-2.2l5.1-5.1l-.8-.8l1-1l.8.8z" />
            </svg>
          </button>
        )}
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={Math.round(hsv.h)}
          aria-label="Hue"
          aria-valuetext={`${Math.round(hsv.h)} degrees`}
          onChange={(e) => emit({ ...hsv, h: +e.target.value })}
          className="hue-range min-w-0 flex-1"
          style={{ ["--hue-thumb" as string]: hueHex }}
        />
      </div>

      {/* hex */}
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-14 flex-none place-items-center rounded-md bg-raised text-[12px] font-medium text-muted">HEX</span>
        <input
          aria-label={`${label} hex value`}
          value={(hexDraft ?? hsvToHex(hsv).replace("#", "")).toUpperCase()}
          onChange={(e) => setHexDraft(e.target.value)}
          onBlur={commitHex}
          onKeyDown={(e) => e.key === "Enter" && commitHex()}
          maxLength={7}
          spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-panel-2 px-2.5 font-mono text-[12.5px] text-fg uppercase outline-none focus-visible:border-fg/40"
        />
      </div>
    </div>,
    document.body,
  );
}
