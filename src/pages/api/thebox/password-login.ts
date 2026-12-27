import { type NextApiRequest, type NextApiResponse } from 'next';

import { getClientIp } from '~/server/clientIp';
import { sessionCookie } from '~/server/reviewerLogin';
import { checkPassword, createWebSession } from '~/server/theboxPassword';
import { getSafeCallbackPath } from '~/utils/callbackPath';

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
  const body = (req.body ?? {}) as Record<string, unknown>;
  const callbackPath = getSafeCallbackPath(body.callbackUrl);
  const back = (error: string) =>
    `/auth/signin?mode=password&error=${encodeURIComponent(error)}${callbackPath ? `&callbackUrl=${encodeURIComponent(callbackPath)}` : ''}`;

  const result = await checkPassword(
    String(body.email ?? ''),
    String(body.password ?? ''),
    getClientIp(req),
  );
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
