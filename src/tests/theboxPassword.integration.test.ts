import assert from 'node:assert/strict';
import { test } from 'node:test';

const databaseUrl = process.env.TEST_DATABASE_URL;

void test(
  'TheBox password sign-in: set, check, wrong guesses, rate limit and removal',
  { skip: !databaseUrl },
  async () => {
    assert.match(new URL(databaseUrl!).pathname, /test/i, 'Refusing to use a non-test database');
    process.env.DATABASE_URL = databaseUrl;
    process.env.SKIP_ENV_VALIDATION = '1';
    process.env.NEXTAUTH_SECRET ??= 'thebox-password-test-secret';
    process.env.NEXTAUTH_URL ??= 'http://localhost:3000';

    const [{ db }, password, { createMobileSession, getMobileSession }] = await Promise.all([
      import('~/server/db'),
      import('~/server/theboxPassword'),
      import('~/server/mobileAuth'),
    ]);
    const suffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const email = `pw-${suffix}@example.com`;
    const ip = `ip-${suffix}`;
    const user = await db.user.create({ data: { email, name: 'Pw' } });

    try {
      // No password yet: refused, even with any guess
      assert.equal(await password.hasPassword(user.id), false);
      assert.deepEqual(await password.checkPassword(email, 'whatever-123', ip), {
        ok: false,
        reason: 'invalid',
      });

      await password.setPassword(user.id, 'correct horse');
      assert.equal(await password.hasPassword(user.id), true);
      const stored = await db.theBoxPassword.findUniqueOrThrow({ where: { userId: user.id } });
      assert.ok(stored.hash.startsWith('scrypt.'));
      assert.ok(!stored.hash.includes('correct horse'));

      assert.equal((await password.checkPassword(email, 'wrong horse', ip)).ok, false);
      // Email matching ignores case and spaces, like the code sign-in
      const right = await password.checkPassword(` ${email.toUpperCase()} `, 'correct horse', ip);
      assert.deepEqual(right, { ok: true, userId: user.id });

      // A web session row and an app session both work for this user
      const web = await password.createWebSession(user.id);
      const row = await db.session.findUniqueOrThrow({
        where: { sessionToken: web.sessionToken },
      });
      assert.equal(row.userId, user.id);
      assert.ok(row.expires.getTime() > Date.now() + 179 * 24 * 60 * 60 * 1000);
      const app = await createMobileSession(user.id);
      assert.equal((await getMobileSession(app.token))?.user.email, email);

      // Changing it: the old one stops working, and every other session is signed out
      const appRow = await db.session.findUniqueOrThrow({ where: { sessionToken: app.token } });
      await password.setPassword(user.id, 'battery staple', { sessionId: appRow.id });
      assert.equal((await password.checkPassword(email, 'correct horse', ip)).ok, false);
      assert.equal((await password.checkPassword(email, 'battery staple', ip)).ok, true);
      assert.ok(await getMobileSession(app.token), 'the session that changed it stays');
      assert.equal(
        await db.session.count({ where: { sessionToken: web.sessionToken } }),
        0,
        'other sessions are signed out',
      );
      await password.setPassword(user.id, 'battery staple', { sessionToken: 'none' });
      assert.equal(await getMobileSession(app.token), null);

      // Longer than the maximum is refused, not cut short
      await password.setPassword(user.id, 'x'.repeat(password.MAX_PASSWORD_LENGTH));
      assert.equal(
        (await password.checkPassword(email, 'x'.repeat(password.MAX_PASSWORD_LENGTH + 1), ip)).ok,
        false,
      );
      await password.setPassword(user.id, 'battery staple');

      // 10 tries per address from one IP per 15 minutes, then even the right one waits there,
      // but the owner on another IP can still sign in
      for (let i = 0; i < 10; i++) await password.checkPassword(email, 'nope', `${ip}-a`);
      const limited = await password.checkPassword(email, 'battery staple', `${ip}-a`);
      assert.equal(limited.ok, false);
      assert.equal(!limited.ok && limited.reason, 'rate_limited');
      assert.equal((await password.checkPassword(email, 'battery staple', `${ip}-b`)).ok, true);
      // A success clears that device's typos
      for (let i = 0; i < 9; i++) await password.checkPassword(email, 'nope', `${ip}-b`);
      assert.equal((await password.checkPassword(email, 'battery staple', `${ip}-b`)).ok, true);
      assert.equal((await password.checkPassword(email, 'battery staple', `${ip}-b`)).ok, true);
      await db.rateLimit.deleteMany({ where: { key: { startsWith: 'password-login:' } } });

      await password.setPassword(user.id, null);
      assert.equal(await password.hasPassword(user.id), false);
      assert.equal((await password.checkPassword(email, 'battery staple', `${ip}-y`)).ok, false);

      // A deleted account can't sign in with a password
      await password.setPassword(user.id, 'battery staple');
      await db.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
      assert.equal((await password.checkPassword(email, 'battery staple', `${ip}-z`)).ok, false);
    } finally {
      await db.rateLimit.deleteMany({ where: { key: { startsWith: 'password-login:' } } });
      await db.session.deleteMany({ where: { userId: user.id } });
      await db.user.delete({ where: { id: user.id } });
      await db.$disconnect();
    }
  },
);
