export default function StatCard({ value, label, tone = "slate" }) {
  const valueTone = {
    emerald: "text-success",
    green: "text-success",
    rose: "text-danger",
    red: "text-danger",
    amber: "text-accent",
    blue: "text-ink",
    slate: "text-ink"
  }[tone] || "text-ink";

  return (
    <div className="min-w-0 rounded-lg border border-line bg-card p-3 shadow-none">
      <p className="ledger-eyebrow">{label}</p>
      <p className={`ledger-number mt-3 break-words text-[22px] font-medium leading-none ${valueTone}`}>{value}</p>
    </div>
  );
}

export const statCardTone = {
  blue: { tone: "blue" },
  amber: { tone: "amber" },
  emerald: { tone: "emerald" },
  rose: { tone: "rose" },
  violet: { tone: "slate" }
};
