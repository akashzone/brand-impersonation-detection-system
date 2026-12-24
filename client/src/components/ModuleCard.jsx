import { STATUSES } from '../lib/labels';

const formatPoints = (points) => Number(points.toFixed(2));

function Evidence({ item }) {
  const { points, description, subject } = item;
  return (
    <li className="grid grid-cols-[3.25rem_1fr] gap-3 py-2.5">
      <span
        className={`h-fit rounded px-1.5 py-0.5 text-center text-sm font-semibold tabular-nums ${
          points > 0 ? 'bg-ink text-white' : 'bg-[#e3e9e5] text-soft'
        }`}
      >
        {points > 0 ? `+${points}` : 'Info'}
      </span>
      <div className="min-w-0">
        <p>{description}</p>
        {/* Never a link, because it can lead to a dangerous page. */}
        {subject && <p className="mt-0.5 font-mono text-sm break-all text-soft">{subject}</p>}
      </div>
    </li>
  );
}

export function ModuleCard({ module }) {
  const { name, status, score, weight, points, explanation, evidence } = module;
  return (
    <section className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-lg font-bold">{name}</h3>
        <p className="text-sm text-soft">
          {STATUSES[status]}
          {score !== null && ` · score ${score} of 100`}
        </p>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div aria-hidden="true" className="h-2 flex-1 rounded-full bg-[#e3e9e5]">
          <div
            className="h-full rounded-full bg-brand"
            style={{ width: `${(points / weight) * 100}%` }}
          />
        </div>
        <p className="text-sm tabular-nums">
          adds <strong>{formatPoints(points)}</strong> of {weight} possible points
        </p>
      </div>
      <p className="mt-3">{explanation}</p>
      {evidence.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {evidence.map((item, index) => (
            <Evidence key={index} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}
