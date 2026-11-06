import type { HTMLAttributes, ReactNode } from "react";

type Tone = "primary" | "success" | "warning" | "danger" | "neutral";

const PILL_TONES: Record<Tone, string> = {
  primary: "bg-indigo-50 text-primary",
  success: "bg-emerald-50 text-success",
  warning: "bg-amber-50 text-warning",
  danger: "bg-red-50 text-danger",
  neutral: "bg-slate-100 text-slate-700",
};

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-card border border-border bg-white ${className}`}
      {...props}
    />
  );
}

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${PILL_TONES[tone]}`}>
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  detail,
  tone = "primary",
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: Tone;
}) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{value}</p>
      {detail != null && <div className="mt-3"><Pill tone={tone}>{detail}</Pill></div>}
    </Card>
  );
}