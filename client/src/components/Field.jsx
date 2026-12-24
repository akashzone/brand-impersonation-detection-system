import { useId } from 'react';

// A label, an input and an optional hint that belong together. "children" is a
// function that receives what the input needs.
export function Field({ label, hint, children }) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {children({ id, className: 'input', ...(hint && { 'aria-describedby': hintId }) })}
      {hint && (
        <p id={hintId} className="mt-1.5 text-sm text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Select({ options, ...props }) {
  return (
    <select {...props}>
      {Object.entries(options).map(([value, name]) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
    </select>
  );
}
