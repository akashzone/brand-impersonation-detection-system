import { useCallback, useEffect, useState } from 'react';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { api, errorText } from '../lib/api';
import {
  CATEGORIES,
  DECISIONS,
  ENTITY_TYPES,
  MODERATION_STATUSES,
  POSSIBLE_DECISIONS,
  formatDate,
} from '../lib/labels';

function SignIn({ onSignedIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    try {
      onSignedIn(await api.signIn(username, password));
    } catch (problem) {
      setError(errorText(problem));
      setPassword('');
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Moderator sign-in</h1>
      <Field label="Username">
        {(field) => (
          <input
            {...field}
            required
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        )}
      </Field>
      <Field label="Password">
        {(field) => (
          <input
            {...field}
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </Field>
      <Notice>{error}</Notice>
      <button type="submit" className="button w-full">
        Sign in
      </button>
    </form>
  );
}

function DecisionForm({ report, onDecided }) {
  const [decision, setDecision] = useState(POSSIBLE_DECISIONS[report.status][0]);
  const [note, setNote] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [isIndependent, setIsIndependent] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    try {
      onDecided(
        await api.decide(report.id, {
          decision,
          note,
          ...(decision === 'PUBLISH' && { publicSummary, isIndependent }),
        }),
      );
    } catch (problem) {
      setError(errorText(problem));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 border-t border-line pt-5">
      <fieldset>
        <legend className="mb-1.5 font-semibold">Decision</legend>
        <div className="flex flex-wrap gap-5">
          {POSSIBLE_DECISIONS[report.status].map((value) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="decision"
                checked={decision === value}
                onChange={() => setDecision(value)}
              />
              {DECISIONS[value]}
            </label>
          ))}
        </div>
      </fieldset>
      {decision === 'PUBLISH' && (
        <>
          <Field
            label="Public summary"
            hint="Everyone can read this. Write only facts that the evidence shows, without names of private people."
          >
            {(field) => (
              <textarea
                {...field}
                required
                minLength={10}
                maxLength={500}
                rows={3}
                value={publicSummary}
                onChange={(event) => setPublicSummary(event.target.value)}
              />
            )}
          </Field>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1.5"
              checked={isIndependent}
              onChange={(event) => setIsIndependent(event.target.checked)}
            />
            <span>
              This report comes from a different person than the others. Three independent reports
              set a message to “High risk”.
            </span>
          </label>
        </>
      )}
      <Field label="Reason" hint="Only moderators see this.">
        {(field) => (
          <textarea
            {...field}
            required
            minLength={3}
            maxLength={1000}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
      <Notice>{error}</Notice>
      <button type="submit" className="button">
        Save decision
      </button>
    </form>
  );
}

function ReportDetail({ id, onBack }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .getCommunityReport(id)
      .then(setReport)
      .catch((problem) => setError(errorText(problem)));
  }, [id]);

  return (
    <div className="space-y-4">
      <button type="button" className="button-quiet" onClick={onBack}>
        Back to the list
      </button>
      <Notice>{error}</Notice>
      {report && (
        <article className="card space-y-5">
          <div>
            <h2 className="text-xl font-bold break-all">{report.entity.value}</h2>
            <p className="text-soft">
              {ENTITY_TYPES[report.entity.type]} · {CATEGORIES[report.category]} ·{' '}
              {MODERATION_STATUSES[report.status]} · {formatDate(report.createdAt)}
            </p>
          </div>
          {[
            ['What happened', report.description],
            ['Evidence', report.evidence],
            ['Public summary', report.publicSummary],
          ].map(
            ([title, text]) =>
              text && (
                <div key={title}>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="break-words whitespace-pre-wrap">{text}</p>
                </div>
              ),
          )}
          {report.otherReports.length > 0 && (
            <div>
              <h3 className="font-semibold">Other reports about this</h3>
              <ul className="mt-1 divide-y divide-line">
                {report.otherReports.map((other) => (
                  <li key={other.id} className="py-2">
                    {other.description}
                    <p className="text-sm text-soft">
                      {MODERATION_STATUSES[other.status]} · {formatDate(other.createdAt)}
                      {other.isIndependent && ' · independent'}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.reviews.length > 0 && (
            <div>
              <h3 className="font-semibold">Decision log</h3>
              <ol className="mt-1 divide-y divide-line">
                {report.reviews.map((review) => (
                  <li key={review.createdAt} className="py-2">
                    <strong>{DECISIONS[review.decision]}</strong> by {review.moderator},{' '}
                    {formatDate(review.createdAt)}
                    <p className="text-soft">{review.note}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {/* A new form for each status, because other decisions are possible. */}
          <DecisionForm key={report.status} report={report} onDecided={setReport} />
        </article>
      )}
    </div>
  );
}

function ReportList({ onOpen }) {
  const [status, setStatus] = useState('SUBMITTED');
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .listReports(status, page)
      .then(setList)
      .catch((problem) => setError(errorText(problem)));
  }, [status, page]);

  return (
    <section className="card space-y-4">
      <h2 className="text-xl font-bold">Reports</h2>
      <div className="flex flex-wrap gap-2">
        {Object.entries(MODERATION_STATUSES).map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            className={status === value ? 'button' : 'button-quiet'}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <Notice>{error}</Notice>
      {list?.reports.length === 0 && <p className="text-soft">There are no reports here.</p>}
      <ul className="divide-y divide-line">
        {list?.reports.map((report) => (
          <li key={report.id}>
            <button
              type="button"
              className="flex w-full flex-wrap justify-between gap-x-4 py-3 text-left hover:text-brand"
              onClick={() => onOpen(report.id)}
            >
              <span className="font-semibold break-all">{report.entity.value}</span>
              <span className="text-sm text-soft">
                {ENTITY_TYPES[report.entity.type]} · {formatDate(report.createdAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list && list.pages > 1 && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="button-quiet"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>
            Page {page} of {list.pages}
          </span>
          <button
            type="button"
            className="button-quiet"
            disabled={page >= list.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

function Correction({ correction, onOpen, onResolved }) {
  const [resolution, setResolution] = useState('');
  const [error, setError] = useState(null);
  const { id, entity, explanation, contact, createdAt } = correction;

  async function submit(event) {
    event.preventDefault();
    try {
      await api.resolveCorrection(id, resolution);
      onResolved();
    } catch (problem) {
      setError(errorText(problem));
    }
  }

  return (
    <li className="space-y-3 py-4">
      <p className="font-semibold break-all">
        {entity.value}{' '}
        <span className="text-sm font-normal text-soft">{formatDate(createdAt)}</span>
      </p>
      <p className="break-words whitespace-pre-wrap">{explanation}</p>
      {contact && <p className="text-sm text-soft">Contact: {contact}</p>}
      <div className="flex flex-wrap gap-2">
        {entity.reports.map((report, index) => (
          <button
            key={report.id}
            type="button"
            className="button-quiet"
            onClick={() => onOpen(report.id)}
          >
            Open published report {index + 1}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-3">
        <Field label="How was it resolved?">
          {(field) => (
            <input
              {...field}
              required
              minLength={3}
              maxLength={1000}
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
            />
          )}
        </Field>
        <Notice>{error}</Notice>
        <button type="submit" className="button">
          Mark as done
        </button>
      </form>
    </li>
  );
}

function Corrections({ onOpen }) {
  const [corrections, setCorrections] = useState([]);
  const load = useCallback(
    () =>
      api
        .listCorrections()
        .then((answer) => setCorrections(answer.corrections))
        .catch(() => {}),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="card">
      <h2 className="text-xl font-bold">Correction requests</h2>
      {corrections.length === 0 && <p className="mt-2 text-soft">There are no open requests.</p>}
      <ul className="divide-y divide-line">
        {corrections.map((correction) => (
          <Correction
            key={correction.id}
            correction={correction}
            onOpen={onOpen}
            onResolved={load}
          />
        ))}
      </ul>
    </section>
  );
}

export function ModerationPage() {
  // undefined means that we don't know yet whether someone is signed in.
  const [moderator, setModerator] = useState(undefined);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    api
      .getModerator()
      .then(setModerator)
      .catch(() => setModerator(null));
  }, []);

  if (moderator === undefined) return <p role="status">Loading</p>;
  if (moderator === null) return <SignIn onSignedIn={setModerator} />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Moderation</h1>
        <button
          type="button"
          className="button-quiet"
          onClick={() => api.signOut().finally(() => setModerator(null))}
        >
          Sign out {moderator.username}
        </button>
      </div>
      {openId ? (
        <ReportDetail id={openId} onBack={() => setOpenId(null)} />
      ) : (
        <>
          <ReportList onOpen={setOpenId} />
          <Corrections onOpen={setOpenId} />
        </>
      )}
    </div>
  );
}
