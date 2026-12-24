import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Notice } from '../components/Notice';
import { ReportActions } from '../components/ReportActions';
import { ReportView } from '../components/ReportView';
import { api, errorText } from '../lib/api';
import { STAGES } from '../lib/labels';

const ASK_EVERY_MS = 1_500;

function Progress({ stage }) {
  const current = STAGES.findIndex(([name]) => name === stage);
  return (
    <section className="card" aria-live="polite">
      <h1 className="text-2xl font-bold">Checking the message</h1>
      <p className="mt-1 text-soft">
        This can take a minute or two if there are links to open. You can keep this page open.
      </p>
      <ol className="mt-5 space-y-3">
        {STAGES.map(([name, label], index) => (
          <li
            key={name}
            aria-current={index === current ? 'step' : undefined}
            className={`flex items-center gap-3 ${index <= current ? 'text-ink' : 'text-soft'}`}
          >
            <span
              aria-hidden="true"
              className={`size-3 rounded-full ${
                index < current
                  ? 'bg-brand'
                  : index === current
                    ? 'bg-[#e0a02c] motion-safe:animate-pulse'
                    : 'border-2 border-[#8a9a9c]'
              }`}
            />
            <span className={index === current ? 'font-semibold' : ''}>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Problem({ children }) {
  return (
    <div className="space-y-4">
      <Notice>{children}</Notice>
      <Link to="/" className="button">
        Check a message
      </Link>
    </div>
  );
}

export function ReportPage() {
  const { id } = useParams();
  // Starts again from nothing when another report is opened.
  return <ReportLoader key={id} id={id} />;
}

function ReportLoader({ id }) {
  const [stage, setStage] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer;

    async function ask() {
      try {
        const status = await api.getStatus(id, controller.signal);
        if (controller.signal.aborted) return;
        if (status.status === 'COMPLETED') {
          setReport(await api.getReport(id));
        } else if (status.status === 'FAILED') {
          setError('The check could not be finished, so there is no result. Please try it again.');
        } else {
          setStage(status.stage);
          timer = setTimeout(ask, ASK_EVERY_MS);
        }
      } catch (problem) {
        if (controller.signal.aborted) return;
        // A short network problem should not end the waiting.
        if (problem.response) setError(errorText(problem));
        else timer = setTimeout(ask, ASK_EVERY_MS * 2);
      }
    }

    ask();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id]);

  if (error) return <Problem>{error}</Problem>;
  if (!report) return <Progress stage={stage} />;
  return (
    <ReportView report={report} loadScreenshot={(picture) => api.getScreenshot(id, picture)}>
      <ReportActions id={id} />
    </ReportView>
  );
}
