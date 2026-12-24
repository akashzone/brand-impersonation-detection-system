import { useState } from 'react';
import { Field, Select } from '../components/Field';
import { Notice } from '../components/Notice';
import { api, errorText } from '../lib/api';
import { CATEGORIES, ENTITY_TYPES, formatDate } from '../lib/labels';

// Shared by the three forms: remembers the result of sending.
function useSending() {
  const [state, setState] = useState({});
  const send = async (action) => {
    setState({ isSending: true });
    try {
      setState({ result: (await action()) ?? true });
      return true;
    } catch (problem) {
      setState({ error: errorText(problem) });
      return false;
    }
  };
  return { ...state, send };
}

function EntityFields({ value, onChange }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="What is it?">
        {(field) => (
          <Select
            {...field}
            options={ENTITY_TYPES}
            value={value.type}
            onChange={(event) => onChange({ ...value, type: event.target.value })}
          />
        )}
      </Field>
      <Field label={ENTITY_TYPES[value.type]}>
        {(field) => (
          <input
            {...field}
            required
            minLength={2}
            maxLength={255}
            autoComplete="off"
            value={value.value}
            onChange={(event) => onChange({ ...value, value: event.target.value })}
          />
        )}
      </Field>
    </div>
  );
}

const NO_ENTITY = { type: 'DOMAIN', value: '' };

function CorrectionForm({ entity }) {
  const [explanation, setExplanation] = useState('');
  const [contact, setContact] = useState('');
  const { result, error, isSending, send } = useSending();

  if (result) return <Notice kind="success">Thank you. A moderator will look at it.</Notice>;
  return (
    <form
      className="space-y-4 border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        send(() => api.requestCorrection({ ...entity, explanation, contact }));
      }}
    >
      <Field label="What is wrong with this record?">
        {(field) => (
          <textarea
            {...field}
            required
            minLength={10}
            maxLength={2000}
            rows={4}
            value={explanation}
            onChange={(event) => setExplanation(event.target.value)}
          />
        )}
      </Field>
      <Field
        label="Your email address (optional)"
        hint="Only for questions. We delete it when the request is done."
      >
        {(field) => (
          <input
            {...field}
            type="email"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
          />
        )}
      </Field>
      <Notice>{error}</Notice>
      <button type="submit" className="button" disabled={isSending}>
        Send correction
      </button>
    </form>
  );
}

function SearchResult({ result }) {
  const [isCorrecting, setIsCorrecting] = useState(false);
  const { type, value, reports } = result;
  if (reports.length === 0) {
    return (
      <p>
        There is no published record about <strong className="break-all">{value}</strong>. That does
        not mean it is genuine.
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <h3 className="font-bold break-all">
        {reports.length === 1 ? '1 published report' : `${reports.length} published reports`} about{' '}
        {value}
      </h3>
      <ul className="divide-y divide-line">
        {reports.map((report, index) => (
          <li key={index} className="py-3">
            <p>{report.publicSummary}</p>
            <p className="mt-1 text-sm text-soft">
              {CATEGORIES[report.category]} · {formatDate(report.publishedAt)}
            </p>
          </li>
        ))}
      </ul>
      {isCorrecting ? (
        <CorrectionForm entity={{ type, value }} />
      ) : (
        <button type="button" className="button-quiet" onClick={() => setIsCorrecting(true)}>
          This is wrong
        </button>
      )}
    </div>
  );
}

function SearchForm() {
  const [entity, setEntity] = useState(NO_ENTITY);
  const { result, error, isSending, send } = useSending();
  return (
    <section className="card space-y-5">
      <h2 className="text-xl font-bold">Look something up</h2>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          send(() => api.searchCommunity(entity));
        }}
      >
        <EntityFields value={entity} onChange={setEntity} />
        <button type="submit" className="button" disabled={isSending}>
          Look up
        </button>
      </form>
      <Notice>{error}</Notice>
      <div aria-live="polite">{result && <SearchResult key={result.value} result={result} />}</div>
    </section>
  );
}

const NO_REPORT = { category: 'ALL', description: '', evidence: '' };

function ReportForm() {
  const [entity, setEntity] = useState(NO_ENTITY);
  const [report, setReport] = useState(NO_REPORT);
  const { result, error, isSending, send } = useSending();
  const change = (name) => (event) => setReport({ ...report, [name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    if (await send(() => api.reportEntity({ ...entity, ...report }))) {
      setEntity(NO_ENTITY);
      setReport(NO_REPORT);
    }
  }

  return (
    <section className="card space-y-5">
      <div>
        <h2 className="text-xl font-bold">Report a suspicious contact</h2>
        <p className="mt-1 max-w-prose text-soft">
          A moderator reads every report. It has no effect until it is published.
        </p>
      </div>
      <form className="space-y-4" onSubmit={submit}>
        <EntityFields value={entity} onChange={setEntity} />
        <Field label="Your field">
          {(field) => (
            <Select
              {...field}
              options={CATEGORIES}
              value={report.category}
              onChange={change('category')}
            />
          )}
        </Field>
        <Field label="What happened?" hint="Describe only facts, such as “asked for a deposit”.">
          {(field) => (
            <textarea
              {...field}
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={report.description}
              onChange={change('description')}
            />
          )}
        </Field>
        <Field
          label="What shows this?"
          hint="Quote the message or describe your evidence. Leave out private details."
        >
          {(field) => (
            <textarea
              {...field}
              required
              minLength={10}
              maxLength={3000}
              rows={5}
              value={report.evidence}
              onChange={change('evidence')}
            />
          )}
        </Field>
        <Notice>{error}</Notice>
        {result && <Notice kind="success">Thank you. A moderator will look at your report.</Notice>}
        <button type="submit" className="button" disabled={isSending}>
          Send report
        </button>
      </form>
    </section>
  );
}

export function CommunityPage() {
  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-3xl font-bold">Community reports</h1>
        <p className="mt-2 max-w-prose text-lg text-soft">
          Other creators report contacts that tried to deceive them. Published reports can raise the
          risk level of a message, but never lower it.
        </p>
      </div>
      <SearchForm />
      <ReportForm />
    </div>
  );
}
