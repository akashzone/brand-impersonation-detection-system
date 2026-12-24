import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { api, errorText } from '../lib/api';

const MAX_LENGTH = 20_000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const tabClass = (isSelected) =>
  `-mb-px border-b-3 px-1 pb-2.5 font-semibold ${isSelected ? 'border-brand text-brand' : 'border-transparent text-soft hover:text-ink'}`;

export function AnalysePage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('text');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [senderEmail, setSenderEmail] = useState('');
  const [error, setError] = useState(null);
  const [isSending, setIsSending] = useState(false);

  const isReady = mode === 'text' ? message.trim() !== '' : file !== null;

  function chooseFile(event) {
    const chosen = event.target.files[0] ?? null;
    const isTooLarge = chosen && chosen.size > MAX_FILE_BYTES;
    setError(isTooLarge ? 'The screenshot must be smaller than 5 MB.' : null);
    setFile(isTooLarge ? null : chosen);
  }

  async function submit(event) {
    event.preventDefault();
    setError(null);
    setIsSending(true);
    try {
      const { id } =
        mode === 'text'
          ? await api.submitMessage(message, senderEmail.trim())
          : await api.submitScreenshot(file, senderEmail.trim());
      navigate(`/reports/${id}`);
    } catch (problem) {
      setError(errorText(problem));
      setIsSending(false);
    }
  }

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-3xl font-bold text-balance sm:text-4xl">
          Is this collaboration offer what it says it is?
        </h1>
        <p className="mt-3 max-w-prose text-lg text-soft">
          Paste the message you received. We check its wording, links, domains and web pages for
          signs of a scam, and show you every reason behind the result.
        </p>
      </div>

      <form onSubmit={submit} className="card space-y-5">
        <div
          role="tablist"
          aria-label="What do you have?"
          className="flex gap-6 border-b border-line"
        >
          {[
            ['text', 'Text'],
            ['screenshot', 'Screenshot'],
          ].map(([value, name]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              className={tabClass(mode === value)}
              onClick={() => {
                setMode(value);
                setError(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>

        {mode === 'text' ? (
          <Field label="Message" hint="Include links and email addresses exactly as you got them.">
            {(field) => (
              <textarea
                {...field}
                rows={9}
                maxLength={MAX_LENGTH}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            )}
          </Field>
        ) : (
          <Field
            key="screenshot"
            label="Screenshot"
            hint="PNG, JPEG or WebP, up to 5 MB. Only English text can be read."
          >
            {(field) => (
              <input
                {...field}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={chooseFile}
              />
            )}
          </Field>
        )}

        <Field label="Sender’s email address (optional)" hint="Helps if it isn’t in the message.">
          {(field) => (
            <input
              {...field}
              type="email"
              maxLength={254}
              autoComplete="off"
              value={senderEmail}
              onChange={(event) => setSenderEmail(event.target.value)}
            />
          )}
        </Field>

        <Notice>{error}</Notice>
        <button type="submit" className="button w-full sm:w-auto" disabled={!isReady || isSending}>
          {isSending ? 'Sending…' : 'Check this message'}
        </button>
      </form>

      <section className="max-w-prose text-sm text-soft">
        <h2 className="font-semibold text-ink">What happens to your message</h2>
        <p className="mt-1">
          We delete the message and screenshot as soon as the check ends, and the report after 24
          hours. During the check, the text may be sent to Google Gemini, and links may be looked up
          at Google Safe Browsing and VirusTotal. Remove private details that aren’t needed.
        </p>
      </section>
    </div>
  );
}
