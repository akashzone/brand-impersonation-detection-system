import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api, errorText, saveFile } from '../lib/api';
import { formatDate } from '../lib/labels';
import { Field, Select } from './Field';
import { Notice } from './Notice';

const DAYS = { 1: '1 day', 3: '3 days', 7: '7 days' };

export function ReportActions({ id }) {
  const navigate = useNavigate();
  const [isSharing, setIsSharing] = useState(false);
  const [days, setDays] = useState('1');
  const [link, setLink] = useState(null);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  const attempt = async (action) => {
    setError(null);
    setMessage(null);
    try {
      await action();
    } catch (problem) {
      setError(errorText(problem));
    }
  };

  const createLink = () =>
    attempt(async () => {
      const { token, expiresAt } = await api.createShareLink(id, Number(days));
      // Browsers never send the part after "#" to a server.
      setLink({ url: `${window.location.origin}/shared#${token}`, expiresAt });
    });
  const copyLink = () =>
    attempt(async () => {
      await navigator.clipboard.writeText(link.url);
      setMessage('Link copied.');
    });
  const revoke = () =>
    attempt(async () => {
      await api.revokeShareLinks(id);
      setLink(null);
      setMessage('All links to this report have stopped working.');
    });
  const remove = () =>
    attempt(async () => {
      if (!window.confirm('Delete this report now? This cannot be undone.')) return;
      await api.deleteReport(id);
      navigate('/');
    });

  return (
    <section aria-label="Report actions" className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="button"
          onClick={() => attempt(async () => saveFile(await api.getPdf(id), 'report.pdf'))}
        >
          Download PDF
        </button>
        <button
          type="button"
          className="button-quiet"
          aria-expanded={isSharing}
          onClick={() => setIsSharing(!isSharing)}
        >
          Share
        </button>
        <button type="button" className="button-quiet" onClick={remove}>
          Delete report
        </button>
      </div>

      {isSharing && (
        <div className="card space-y-4">
          <p>Anyone with the link can read this report until the link expires.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Link works for">
              {(field) => (
                <Select
                  {...field}
                  options={DAYS}
                  value={days}
                  onChange={(event) => setDays(event.target.value)}
                />
              )}
            </Field>
            <button type="button" className="button" onClick={createLink}>
              Create link
            </button>
            <button type="button" className="button-quiet" onClick={revoke}>
              Stop all links
            </button>
          </div>
          {link && (
            <div className="space-y-3">
              <Field
                label="Share link"
                hint={`Works until ${formatDate(link.expiresAt)}. It is shown only now.`}
              >
                {(field) => (
                  <input
                    {...field}
                    readOnly
                    value={link.url}
                    onFocus={(event) => event.target.select()}
                  />
                )}
              </Field>
              <button type="button" className="button-quiet" onClick={copyLink}>
                Copy link
              </button>
            </div>
          )}
        </div>
      )}
      <Notice>{error}</Notice>
      <Notice kind="success">{message}</Notice>
    </section>
  );
}
