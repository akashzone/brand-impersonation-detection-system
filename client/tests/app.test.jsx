import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { api } from '../src/lib/api';

vi.mock('../src/lib/api', async (original) => {
  const actual = await original();
  const names = Object.keys(actual.api);
  return { ...actual, api: Object.fromEntries(names.map((name) => [name, vi.fn()])) };
});

const REPORT = {
  id: 'r1',
  score: 27,
  tier: 'CAUTION',
  tierFromScore: 'UNVERIFIED',
  summary: 'Some indicators were found.',
  completenessNote: 'Incomplete analysis: some checks could not be finished.',
  community: { status: 'APPLIED', outcome: 'REPORTED', reports: 1, explanation: 'One report.' },
  modules: [
    {
      module: 'M3',
      name: 'Domain analysis',
      status: 'APPLIED',
      score: 90,
      weight: 30,
      points: 27,
      explanation: 'The most suspicious domain counts.',
      evidence: [
        {
          ruleId: 'M3_ONE_LETTER_FROM_BRAND',
          points: 90,
          description: 'One letter away from Adidas.',
          subject: 'https://addidas.com/<img src=x onerror=alert(1)>',
        },
      ],
    },
    {
      module: 'M2',
      name: 'Link and file reputation',
      status: 'UNAVAILABLE',
      score: null,
      weight: 35,
      points: 0,
      explanation: 'The links could not be checked.',
      evidence: [],
    },
  ],
  screenshots: [],
  completedAt: '2026-12-24T10:00:00Z',
  expiresAt: '2026-12-25T10:00:00Z',
};

const refusal = (message) => ({ response: { data: { error: { message } } } });
const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  api.listCorrections.mockResolvedValue({ corrections: [] });
});

describe('checking a message', () => {
  it('sends the message and shows the finished report', async () => {
    api.submitMessage.mockResolvedValue({ id: 'r1' });
    api.getStatus.mockResolvedValue({ status: 'COMPLETED' });
    api.getReport.mockResolvedValue(REPORT);
    show('/');
    const button = screen.getByRole('button', { name: 'Check this message' });
    expect(button).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Message'), 'Hello');
    await userEvent.click(button);

    expect(await screen.findByRole('heading', { name: 'Caution' })).toBeInTheDocument();
    expect(api.submitMessage).toHaveBeenCalledWith('Hello', '');
  });

  it('keeps the message when sending fails', async () => {
    api.submitMessage.mockRejectedValue(refusal('Too many requests.'));
    show('/');

    await userEvent.type(screen.getByLabelText('Message'), 'Hello');
    await userEvent.click(screen.getByRole('button', { name: 'Check this message' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests.');
    expect(screen.getByLabelText('Message')).toHaveValue('Hello');
  });

  it('refuses a screenshot that is too large before sending it', async () => {
    show('/');
    await userEvent.click(screen.getByRole('tab', { name: 'Screenshot' }));
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' });

    await userEvent.upload(screen.getByLabelText('Screenshot'), file);

    expect(screen.getByRole('alert')).toHaveTextContent('5 MB');
    expect(screen.getByRole('button', { name: 'Check this message' })).toBeDisabled();
  });
});

describe('the report page', () => {
  const open = async (report = REPORT) => {
    api.getStatus.mockResolvedValue({ status: 'COMPLETED' });
    api.getReport.mockResolvedValue(report);
    const view = show('/reports/r1');
    await screen.findByText(report.summary);
    return view;
  };

  it('shows the current step while it waits', async () => {
    api.getStatus.mockResolvedValue({ status: 'PROCESSING', stage: 'CHECKING' });
    show('/reports/r1');

    await waitFor(() =>
      expect(screen.getByText(/Checking links/).closest('li')).toHaveAttribute(
        'aria-current',
        'step',
      ),
    );
  });

  it('says so when a check failed or a report is gone', async () => {
    api.getStatus.mockResolvedValue({ status: 'FAILED' });
    const view = show('/reports/r1');
    expect(await screen.findByRole('alert')).toHaveTextContent('there is no result');
    view.unmount();

    api.getStatus.mockRejectedValue(refusal('This report does not exist.'));
    show('/reports/r2');
    expect(await screen.findByRole('alert')).toHaveTextContent('does not exist');
  });

  it('explains gaps and why the tier is higher than the score', async () => {
    await open();

    expect(screen.getByText(/Incomplete analysis/)).toBeInTheDocument();
    expect(screen.getByText(/Community reports raised it/)).toBeInTheDocument();
    expect(screen.getByText('Not checked')).toBeInTheDocument();
  });

  it('shows dangerous addresses as text and never as a link', async () => {
    const { container } = await open();

    expect(screen.getByText(REPORT.modules[0].evidence[0].subject)).toBeInTheDocument();
    expect(container.querySelector('a[href*="addidas"], img[onerror]')).toBeNull();
  });

  it('never says that something is safe', async () => {
    const { container } = await open({ ...REPORT, tier: 'UNVERIFIED', score: 0 });

    expect(container.textContent).not.toMatch(/\bsafe\b/i);
  });

  it('puts the share token behind "#", where servers do not see it', async () => {
    api.createShareLink.mockResolvedValue({ token: 'TOKEN', expiresAt: REPORT.expiresAt });
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Share' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create link' }));

    expect(await screen.findByLabelText('Share link')).toHaveValue(
      `${window.location.origin}/shared#TOKEN`,
    );
  });
});

describe('a shared report', () => {
  it('can be read but not changed', async () => {
    api.getShared.mockResolvedValue(REPORT);
    show('/shared#TOKEN');

    expect(await screen.findByText(REPORT.summary)).toBeInTheDocument();
    expect(api.getShared).toHaveBeenCalledWith('TOKEN');
    expect(screen.queryByRole('button', { name: /Delete|Share/ })).toBeNull();
  });
});

describe('community reports', () => {
  it('does not present a missing record as good news', async () => {
    api.searchCommunity.mockResolvedValue({ type: 'DOMAIN', value: 'a.com', reports: [] });
    show('/community');

    await userEvent.type(screen.getAllByLabelText('Website or domain')[0], 'a.com');
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    expect(await screen.findByText(/does not mean it is genuine/)).toBeInTheDocument();
  });
});

describe('moderation', () => {
  it('shows nothing but the sign-in form to visitors', async () => {
    api.getModerator.mockRejectedValue(refusal('Please sign in.'));
    show('/moderation');

    expect(await screen.findByRole('heading', { name: 'Moderator sign-in' })).toBeInTheDocument();
    expect(api.listReports).not.toHaveBeenCalled();
  });

  it('publishes a report with a summary and a reason', async () => {
    const report = {
      id: 'c1',
      status: 'UNDER_REVIEW',
      category: 'FOOD',
      createdAt: '2026-12-24T10:00:00Z',
      entity: { type: 'DOMAIN', value: 'evil.xyz' },
      description: 'Asked for a deposit.',
      evidence: 'An email.',
      publicSummary: null,
      reviews: [],
      otherReports: [],
    };
    api.getModerator.mockResolvedValue({ username: 'mod' });
    api.listReports.mockResolvedValue({ reports: [report], page: 1, pages: 1, total: 1 });
    api.getCommunityReport.mockResolvedValue(report);
    api.decide.mockResolvedValue({ ...report, status: 'PUBLISHED' });
    show('/moderation');

    await userEvent.click(await screen.findByRole('button', { name: /evil\.xyz/ }));
    await userEvent.type(await screen.findByLabelText('Public summary'), 'Asked for a deposit.');
    await userEvent.type(screen.getByLabelText('Reason'), 'Checked.');
    await userEvent.click(screen.getByRole('button', { name: 'Save decision' }));

    expect(api.decide).toHaveBeenCalledWith('c1', {
      decision: 'PUBLISH',
      note: 'Checked.',
      publicSummary: 'Asked for a deposit.',
      isIndependent: false,
    });
    expect(await screen.findByLabelText('Take down')).toBeInTheDocument();
  });
});
