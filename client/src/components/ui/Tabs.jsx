export default function Tabs({ tabs, value, onChange, className = "" }) {
  return (
    <div className={`inline-flex rounded-md border border-line bg-card p-1 shadow-none ${className}`} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={`rounded-md px-3 py-2 text-sm font-medium transition ${
            value === tab.value
              ? "bg-accent text-ink"
              : "text-muted hover:text-ink"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
