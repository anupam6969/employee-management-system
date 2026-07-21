const tones = {
  blue: "border-accent text-accent",
  emerald: "border-success text-success",
  amber: "border-accent text-accent",
  rose: "border-danger text-danger",
  slate: "border-line text-muted"
};

export default function Badge({ children, tone = "slate", className = "" }) {
  return (
    <span className={`inline-flex items-center rounded border bg-paper px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] ${tones[tone]} ${className}`}>
      {children || "N/A"}
    </span>
  );
}
