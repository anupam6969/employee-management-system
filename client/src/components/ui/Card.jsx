import { motion as Motion } from "framer-motion";

export default function Card({ children, className = "", hover = false, ...props }) {
  return (
    <Motion.section
      whileHover={hover ? { y: -3 } : undefined}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={`min-w-0 rounded-lg border border-line bg-card shadow-none ${className}`}
      {...props}
    >
      {children}
    </Motion.section>
  );
}

export function SectionHeader({ eyebrow, title, description, actions, className = "" }) {
  return (
    <div className={`flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between ${className}`}>
      <div>
        {eyebrow && <p className="ledger-eyebrow">{eyebrow}</p>}
        <h2 className="mt-1 text-xl font-medium tracking-tight text-ink">{title}</h2>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
