const cookieParser = require('cookie-parser');
const express = require('express');
const { AppError } = require('../../lib/errors');
const { validate } = require('../middleware/validate');
const { reportId } = require('../schemas/analysis');
const { decision, reportList, resolution, signIn } = require('../schemas/community');

const COOKIE = 'moderator_session';
const QUARTER_HOUR_MS = 15 * 60 * 1000;

function moderationRoutes({ moderators, moderation, limiter, clientOrigin, secureCookies }) {
  const router = express.Router();
  const cookieOptions = {
    // Scripts can't read the cookie, and other websites can't make the browser
    // send it.
    httpOnly: true,
    sameSite: 'strict',
    secure: secureCookies,
    path: '/api/moderation',
  };

  // A second protection against requests that another website starts.
  function requireOwnOrigin(req, _res, next) {
    const origin = req.get('Origin');
    if (req.method !== 'GET' && origin && origin !== clientOrigin) {
      throw new AppError(403, 'WRONG_ORIGIN', 'This request came from another website.');
    }
    next();
  }

  async function requireModerator(req, _res, next) {
    const token = req.cookies[COOKIE];
    const moderator = typeof token === 'string' ? await moderators.findByToken(token) : null;
    if (!moderator) throw new AppError(401, 'NOT_SIGNED_IN', 'Please sign in.');
    req.moderator = moderator;
    next();
  }

  router.use(cookieParser(), requireOwnOrigin, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/sign-in',
    limiter('sign-in', { limit: 10, windowMs: QUARTER_HOUR_MS }),
    validate('body', signIn),
    async (req, res) => {
      const { username, password } = req.valid.body;
      const session = await moderators.signIn(username, password);
      if (!session) {
        throw new AppError(401, 'WRONG_CREDENTIALS', 'The username or password is wrong.');
      }
      res
        .cookie(COOKIE, session.token, { ...cookieOptions, maxAge: session.maxAge })
        .json({ username: session.username });
    },
  );

  // Everything below needs a signed-in moderator.
  router.use(requireModerator);

  router.get('/me', (req, res) => {
    res.json({ username: req.moderator.username });
  });

  router.post('/sign-out', async (req, res) => {
    await moderators.signOut(req.cookies[COOKIE]);
    res.clearCookie(COOKIE, cookieOptions).status(204).end();
  });

  router.get('/reports', validate('query', reportList), async (req, res) => {
    res.json(await moderation.listReports(req.valid.query));
  });

  router.get('/reports/:id', validate('params', reportId), async (req, res) => {
    res.json(await moderation.getReport(req.valid.params.id));
  });

  router.post(
    '/reports/:id/decisions',
    validate('params', reportId),
    validate('body', decision),
    async (req, res) => {
      const { id } = req.valid.params;
      res.json(await moderation.decide(id, req.valid.body, req.moderator.id));
    },
  );

  router.get('/corrections', async (_req, res) => {
    res.json({ corrections: await moderation.listCorrections() });
  });

  router.post(
    '/corrections/:id/resolve',
    validate('params', reportId),
    validate('body', resolution),
    async (req, res) => {
      const { id } = req.valid.params;
      await moderation.resolveCorrection(id, req.valid.body.resolution, req.moderator.id);
      res.status(204).end();
    },
  );

  return router;
}

module.exports = { moderationRoutes };
