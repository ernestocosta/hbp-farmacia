import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Anima um número de onde estava até o novo valor (respeita "reduzir movimento"). */
export function CountUp({
  value,
  format,
  duration = 900,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (prefersReducedMotion()) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      const v = p >= 1 ? target : from + (target - from) * e;
      current.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{format(shown)}</>;
}

/** Faixa única de indicadores, separada por linhas finas. */
export function KpiStrip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid rounded-xl border bg-card overflow-hidden divide-y sm:divide-y-0 sm:divide-x mb-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function KpiCell({
  label,
  value,
  hint,
  icon,
  anchor = false,
  textValue = false,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  /** Destaque em verde-tinta (usado no Custo total). */
  anchor?: boolean;
  /** Valor em texto (nome de antibiótico, setor...) em vez de número. */
  textValue?: boolean;
}) {
  return (
    <div className={cn("px-6 py-5 min-w-0", anchor && "bg-ink text-ink-foreground")}>
      <div className="flex items-start justify-between gap-3">
        <div
          className={cn(
            "text-[11px] uppercase tracking-[0.07em] font-semibold",
            anchor ? "text-ink-foreground/75" : "text-muted-foreground",
          )}
        >
          {label}
        </div>
        {icon && (
          <div className={cn("shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]", anchor ? "text-[#8fe0a2]" : "text-muted-foreground")}>
            {icon}
          </div>
        )}
      </div>
      <div
        className={cn(
          "mt-2.5 truncate",
          textValue
            ? "text-xl font-semibold tracking-tight"
            : cn(
                "font-mono font-medium tabular-nums tracking-tighter",
                anchor ? "text-[clamp(1.4rem,1.9vw,1.9rem)]" : "text-[clamp(1.25rem,1.6vw,1.6rem)]",
              ),
        )}
      >
        {value}
      </div>
      {hint && (
        <div className={cn("mt-1 text-xs", anchor ? "text-ink-foreground/75" : "text-muted-foreground")}>{hint}</div>
      )}
    </div>
  );
}
