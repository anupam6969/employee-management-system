export default function StatCard({ icon: Icon, accentColor, iconBg, iconColor, value, label }) {
  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.04)] dark:bg-slate-900 dark:shadow-[0_1px_2px_rgba(0,0,0,0.24),0_4px_12px_rgba(0,0,0,0.18)]">
      <div className={`absolute left-0 right-0 top-0 h-[3px] ${accentColor}`} aria-hidden="true" />
      <span className={`mb-5 flex h-11 w-11 items-center justify-center rounded-full ${iconBg} ${iconColor}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <p className="break-words text-3xl font-semibold leading-none tracking-tight text-gray-900 dark:text-white">{value}</p>
      <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

export const statCardTone = {
  blue: { accentColor: "bg-blue-500", iconBg: "bg-blue-50 dark:bg-blue-500/15", iconColor: "text-blue-600 dark:text-blue-300" },
  amber: { accentColor: "bg-amber-500", iconBg: "bg-amber-50 dark:bg-amber-500/15", iconColor: "text-amber-600 dark:text-amber-300" },
  emerald: { accentColor: "bg-emerald-500", iconBg: "bg-emerald-50 dark:bg-emerald-500/15", iconColor: "text-emerald-600 dark:text-emerald-300" },
  rose: { accentColor: "bg-rose-500", iconBg: "bg-rose-50 dark:bg-rose-500/15", iconColor: "text-rose-600 dark:text-rose-300" },
  violet: { accentColor: "bg-violet-500", iconBg: "bg-violet-50 dark:bg-violet-500/15", iconColor: "text-violet-600 dark:text-violet-300" }
};
