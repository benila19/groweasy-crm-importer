interface Props {
  label: string;
  value: number | string;
  tone?: "default" | "success" | "warning";
}

const toneClasses = {
  default: "bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100",
  success: "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400",
  warning: "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400",
};

export default function StatCard({ label, value, tone = "default" }: Props) {
  return (
    <div className={`rounded-xl px-5 py-4 ${toneClasses[tone]}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-medium opacity-80">{label}</p>
    </div>
  );
}
