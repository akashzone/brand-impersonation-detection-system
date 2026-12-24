const STYLES = {
  error: 'border-high/40 bg-red-50 text-high',
  warning: 'border-caution/40 bg-amber-50 text-caution',
  success: 'border-brand/40 bg-emerald-50 text-brand',
};

export function Notice({ kind = 'error', children }) {
  if (!children) return null;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`rounded-md border px-4 py-3 font-medium ${STYLES[kind]}`}
    >
      {children}
    </div>
  );
}
