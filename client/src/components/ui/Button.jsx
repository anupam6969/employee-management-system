import { motion as Motion } from "framer-motion";

const variants = {
  primary: "bg-accent text-ink hover:bg-accent",
  secondary: "bg-ink text-paper hover:bg-ink",
  outline: "border border-line bg-paper text-ink hover:bg-card",
  ghost: "text-muted hover:bg-paper hover:text-ink",
  danger: "border border-danger bg-paper text-danger",
  success: "border border-success bg-paper text-success"
};

const sizes = {
  sm: "h-9 px-3 text-xs",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-5 text-sm"
};

export default function Button({
  children,
  className = "",
  variant = "primary",
  size = "md",
  icon: Icon,
  type = "button",
  ...props
}) {
  return (
    <Motion.button
      whileTap={{ scale: 0.98 }}
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-medium shadow-none transition disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {Icon && <Icon size={16} aria-hidden="true" />}
      {children}
    </Motion.button>
  );
}
