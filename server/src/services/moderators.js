const { createHash, randomBytes } = require('node:crypto');
const argon2 = require('argon2');

const SESSION_MS = 8 * 60 * 60 * 1000;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Accounts and sessions of moderators. There is no way to sign up.
function createModeratorService({ database, now = () => new Date() }) {
  let decoyHash;

  return {
    // Creates an account or gives an existing one a new password.
    async setPassword(username, password) {
      const passwordHash = await argon2.hash(password);
      const { id } = await database.moderator.upsert({
        where: { username },
        create: { username, passwordHash },
        update: { passwordHash },
      });
      await database.moderatorSession.deleteMany({ where: { moderatorId: id } });
    },

    // Returns a session token, or null if the username or password is wrong.
    async signIn(username, password) {
      const moderator = await database.moderator.findUnique({ where: { username } });
      // Unknown names take as long as wrong passwords, so the response time
      // doesn't tell anyone which names exist.
      decoyHash ??= await argon2.hash(randomBytes(16).toString('hex'));
      const isCorrect = await argon2.verify(moderator?.passwordHash ?? decoyHash, password);
      const isSignedIn = Boolean(moderator) && isCorrect;

      await database.auditLog.create({
        data: {
          action: isSignedIn ? 'MODERATOR_SIGNED_IN' : 'MODERATOR_SIGN_IN_FAILED',
          targetType: 'MODERATOR',
          targetId: moderator?.id,
          actor: isSignedIn ? moderator.id : 'visitor',
        },
      });
      if (!isSignedIn) return null;

      const token = randomBytes(32).toString('base64url');
      await database.moderatorSession.create({
        data: {
          tokenHash: hashToken(token),
          moderatorId: moderator.id,
          expiresAt: new Date(now().getTime() + SESSION_MS),
        },
      });
      return { token, username, maxAge: SESSION_MS };
    },

    async findByToken(token) {
      const session = await database.moderatorSession.findFirst({
        where: { tokenHash: hashToken(token), expiresAt: { gt: now() } },
        select: { moderator: { select: { id: true, username: true } } },
      });
      return session?.moderator ?? null;
    },

    async signOut(token) {
      await database.moderatorSession.deleteMany({ where: { tokenHash: hashToken(token) } });
    },
  };
}

module.exports = { createModeratorService };
