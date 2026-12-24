import { TIERS } from '../lib/labels';
import { Notice } from './Notice';

// The score on a scale from 0 to 100, with the limits of the three tiers.
function Scale({ score, tier }) {
  return (
    <div aria-hidden="true" className="mt-6">
      <div className="relative h-3 rounded-full bg-[#e3e9e5]">
        <div
          className={`h-full rounded-full ${TIERS[tier].fill}`}
          style={{ width: `${Math.max(score, 2)}%` }}
        />
        <span className="absolute inset-y-0 left-[34%] w-0.5 bg-card" />
        <span className="absolute inset-y-0 left-[67%] w-0.5 bg-card" />
      </div>
      <div className="mt-1.5 grid grid-cols-[34fr_33fr_33fr] text-sm text-soft">
        <span>Unverified</span>
        <span>Caution</span>
        <span>High risk</span>
      </div>
    </div>
  );
}

export function ScoreSummary({ report }) {
  const { tier, tierFromScore, score, summary, completenessNote, community } = report;
  return (
    <section className="card" aria-labelledby="result">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h1 id="result" className={`text-3xl font-bold sm:text-4xl ${TIERS[tier].text}`}>
          {TIERS[tier].name}
        </h1>
        <p className="text-soft">
          <strong className="text-2xl text-ink tabular-nums">{score}</strong> of 100 points
        </p>
      </div>
      <Scale score={score} tier={tier} />
      <p className="mt-5 max-w-prose text-lg">{summary}</p>
      {tier !== tierFromScore && (
        <p className="mt-2 max-w-prose font-medium">
          The score alone would mean “{TIERS[tierFromScore].name}”. Community reports raised it.
        </p>
      )}
      <p className="mt-2 max-w-prose text-soft">{community.explanation}</p>
      {completenessNote && (
        <div className="mt-5">
          <Notice kind="warning">{completenessNote}</Notice>
        </div>
      )}
    </section>
  );
}
