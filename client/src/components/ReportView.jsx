import { useEffect, useState } from 'react';
import { formatDate } from '../lib/labels';
import { ModuleCard } from './ModuleCard';
import { ScoreSummary } from './ScoreSummary';

function Screenshot({ url, load }) {
  const [source, setSource] = useState(null);

  useEffect(() => {
    let address = null;
    let isGone = false;
    load()
      .then((blob) => {
        if (isGone) return;
        address = URL.createObjectURL(blob);
        setSource(address);
      })
      .catch(() => {});
    return () => {
      isGone = true;
      if (address) URL.revokeObjectURL(address);
    };
    // The picture of a report never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <figure className="card">
      {source ? (
        <img
          src={source}
          alt={`How the page ${url} looked`}
          className="max-h-96 w-full rounded border border-line object-cover object-top"
        />
      ) : (
        <div className="grid h-40 place-items-center rounded bg-[#e3e9e5] text-soft">
          Loading the picture
        </div>
      )}
      <figcaption className="mt-2 font-mono text-sm break-all text-soft">{url}</figcaption>
    </figure>
  );
}

const ADVICE = [
  'Find the brand’s official website yourself and ask there whether the offer is real.',
  'Never pay a fee or deposit to get a collaboration.',
  'Never share passwords or one-time codes, and don’t open files before you have checked the sender.',
];

// A finished report. The owner and people with a share link see the same.
export function ReportView({ report, loadScreenshot, children }) {
  return (
    <div className="space-y-8">
      <ScoreSummary report={report} />
      {children}

      <section>
        <h2 className="mb-3 text-xl font-bold">What was checked</h2>
        <div className="space-y-4">
          {report.modules.map((module) => (
            <ModuleCard key={module.module} module={module} />
          ))}
        </div>
      </section>

      {report.screenshots.length > 0 && (
        <section>
          <h2 className="text-xl font-bold">How the linked pages looked</h2>
          <p className="mt-1 mb-3 text-soft">
            Opened in an isolated browser. These are only pictures, so they are harmless.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {report.screenshots.map(({ id, url }) => (
              <Screenshot key={id} url={url} load={() => loadScreenshot(id)} />
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="text-xl font-bold">Before you answer</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          {ADVICE.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-soft">
          Checked on {formatDate(report.completedAt)}. This report is deleted on{' '}
          {formatDate(report.expiresAt)}.
        </p>
      </section>
    </div>
  );
}
