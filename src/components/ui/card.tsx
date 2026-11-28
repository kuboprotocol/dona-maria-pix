import * as React from "react";
import { cn } from "@/lib/utils";

// Componentes no padrão shadcn/ui (MIT): https://ui.shadcn.com
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-2xl border border-white/10 bg-card/70 text-card-foreground shadow-xl backdrop-blur-xl", className)}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: "default" | "success" | "warning" | "muted" }) {
  const tones = {
    default: "border-primary/40 bg-primary/15 text-violet-200",
    success: "border-emerald-400/40 bg-emerald-400/15 text-emerald-200",
    warning: "border-amber-400/40 bg-amber-400/15 text-amber-200",
    muted: "border-white/10 bg-white/5 text-muted-foreground",
  } as const;
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium", tones[tone], className)}
      {...props}
    />
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full rounded-xl border border-white/10 bg-black/30 px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
