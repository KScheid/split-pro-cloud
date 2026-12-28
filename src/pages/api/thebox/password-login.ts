import { type NextApiRequest, type NextApiResponse } from 'next';
import { z } from 'zod';

import { getClientIp } from '~/server/clientIp';
import { sessionCookie } from '~/server/reviewerLogin';
import { MAX_PASSWORD_LENGTH, checkPassword, createWebSession } from '~/server/theboxPassword';
import { getSafeCallbackPath } from '~/utils/callbackPath';

const bodySchema = z.object({
  email: z.string().max(320),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  callbackUrl: z.string().max(2048).optional(),
});

/**
 * The form must come from a page on this same address: browsers send Origin with every form POST
 * (Referer as a fallback). Stops another site from posting the form (login CSRF) or using up the
 * attempt limits.
 */
const isSameOrigin = (req: NextApiRequest) => {
  const host = req.headers.host;
  const source = req.headers.origin ?? req.headers.referer;
  if (!host || !source || 'null' === source) return false;
  try {
    return new URL(source).host === host;
  } catch {
    return false;
  }
};

/**
 * TheBox fork: POST /api/thebox/password-login, the sign-in page's email + password form. Back to
 * the sign-in page with an error, or on to where sign-in was asked for.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if ('POST' !== req.method) {
    res.setHeader('allow', 'POST');
    res.status(405).end();
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  if (!isSameOrigin(req)) {
    res.status(403).end();
    return;
  }
  const parsed = bodySchema.safeParse(req.body ?? {});
  const callbackPath = getSafeCallbackPath(parsed.success ? parsed.data.callbackUrl : undefined);
  const back = (error: string) =>
    `/auth/signin?mode=password&error=${encodeURIComponent(error)}${callbackPath ? `&callbackUrl=${encodeURIComponent(callbackPath)}` : ''}`;
  if (!parsed.success) {
    res.redirect(303, back('PasswordInvalid'));
    return;
  }

  const result = await checkPassword(parsed.data.email, parsed.data.password, getClientIp(req));
  if (!result.ok) {
    res.redirect(
      303,
      back(
        'rate_limited' === result.reason
          ? `RateLimited:${Math.max(1, Math.ceil(result.retryAfterSeconds / 60))}`
          : 'PasswordInvalid',
      ),
    );
    return;
  }
  const { sessionToken, expires } = await createWebSession(result.userId);
  res.setHeader('set-cookie', sessionCookie(sessionToken, expires));
  res.redirect(303, callbackPath ?? '/balances');
}
