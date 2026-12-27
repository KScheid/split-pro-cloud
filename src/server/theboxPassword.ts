import { randomBytes, timingSafeEqual } from 'crypto';

import { WEB_SESSION_MAX_AGE_SECONDS, authAdapter } from '~/server/auth';
import { db } from '~/server/db';
import { tryNormalizeEmail } from '~/server/emailIdentifier';
import { type RateLimitRule, consumeRateLimits } from '~/server/rateLimit';

import { deriveReviewerKey, parseReviewerHash } from './reviewerPassword';

/**
 * TheBox fork: sign in with email + password, beside the email code. A person sets a password on
 * their profile once they're signed in (with a code); after that the web sign-in page and the app
 * take it. Stored as a scrypt hash in TheBoxPassword, compared in constant time; attempts are rate
 * limited per address and per IP, and logged without the password.
 */

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 200;

const MINUTE = 60;

const RULES = {
  perEmail: { name: 'password-login:email:15m', limit: 10, windowSeconds: 15 * MINUTE },
  perIp: { name: 'password-login:ip:15m', limit: 30, windowSeconds: 15 * MINUTE },
} satisfies Record<string, RateLimitRule>;

// Compared against when the address has no password, so a miss takes as long as a wrong password.
const DUMMY_SALT = randomBytes(32);

export const hashPassword = async (password: string) => {
  const salt = randomBytes(32);
  const key = await deriveReviewerKey(password, salt);
  return `scrypt.${salt.toString('base64url')}.${key.toString('base64url')}`;
};

export const isValidNewPassword = (password: string) =>
  MIN_PASSWORD_LENGTH <= password.length && password.length <= MAX_PASSWORD_LENGTH;

export const setPassword = async (userId: number, password: string | null) => {
  if (null === password) {
    await db.theBoxPassword.deleteMany({ where: { userId } });
    return;
  }
  const hash = await hashPassword(password);
  await db.theBoxPassword.upsert({
    where: { userId },
    create: { userId, hash },
    update: { hash },
  });
};

export const hasPassword = async (userId: number) =>
  !!(await db.theBoxPassword.findUnique({ where: { userId }, select: { userId: true } }));

export type PasswordCheck =
  | { ok: true; userId: number }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'rate_limited'; retryAfterSeconds: number };

/** Checks an email + password. Counts every attempt, right or wrong. */
export const checkPassword = async (
  rawEmail: string,
  password: string,
  ip: string,
): Promise<PasswordCheck> => {
  const email = tryNormalizeEmail(rawEmail.slice(0, 320));
  const limit = await consumeRateLimits([
    [RULES.perIp, ip],
    ...(email ? ([[RULES.perEmail, email]] as [RateLimitRule, string][]) : []),
  ]);
  if (!limit.allowed) {
    console.warn('[password-login] rate limited', { ip });
    return { ok: false, reason: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds };
  }

  const user = email
    ? await db.user.findFirst({
        where: { email, deletedAt: null },
        select: { id: true, theboxPassword: { select: { hash: true } } },
      })
    : null;
  const stored = parseReviewerHash(user?.theboxPassword?.hash);
  const derived = await deriveReviewerKey(
    password.slice(0, MAX_PASSWORD_LENGTH),
    stored?.salt ?? DUMMY_SALT,
  );
  if (!user || !stored || !timingSafeEqual(derived, stored.hash)) {
    console.warn('[password-login] failed', { ip });
    return { ok: false, reason: 'invalid' };
  }
  return { ok: true, userId: user.id };
};

/** A web (cookie) session, the same Session row an email code sign-in makes. */
export const createWebSession = async (userId: number) => {
  const sessionToken = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + WEB_SESSION_MAX_AGE_SECONDS * 1000);
  await authAdapter.createSession!({ sessionToken, userId: userId as unknown as string, expires });
  return { sessionToken, expires };
};
