import { motion as Motion } from "framer-motion";

export default function Card({ title, value }) {
  return (
    <Motion.div
      className="rounded-lg border border-line bg-card p-5 shadow-none transition-all"
    >
      <p className="ledger-eyebrow">{title}</p>
      <h2 className="ledger-number mt-3 text-2xl font-medium text-ink">{value}</h2>
    </Motion.div>
  );
}
