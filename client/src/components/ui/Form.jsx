export function Field({ label, hint, error, children }) {
  return (
    <label className="block text-sm font-medium text-muted">
      <span>{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && !error && <p className="mt-1.5 text-xs text-faint">{hint}</p>}
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
    </label>
  );
}

const controlClass =
  "w-full rounded-md border border-line bg-card px-4 py-3 text-sm text-ink shadow-none transition placeholder:text-faint focus:border-accent";

export function Input({ label, hint, error, className = "", required = true, ...props }) {
  return (
    <Field label={label} hint={hint} error={error}>
      <input required={required} className={`${controlClass} ${error ? "border-danger focus:border-danger" : ""} ${className}`} {...props} />
    </Field>
  );
}

export function Textarea({ label, hint, error, className = "", required = true, rows = 4, ...props }) {
  return (
    <Field label={label} hint={hint} error={error}>
      <textarea required={required} rows={rows} className={`${controlClass} min-h-24 resize-y ${error ? "border-danger focus:border-danger" : ""} ${className}`} {...props} />
    </Field>
  );
}

export function Select({ label, hint, error, children, className = "", required = true, ...props }) {
  return (
    <Field label={label} hint={hint} error={error}>
      <select required={required} className={`${controlClass} ${error ? "border-danger focus:border-danger" : ""} ${className}`} {...props}>
        {children}
      </select>
    </Field>
  );
}
