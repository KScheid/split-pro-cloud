import { z } from 'zod';

import { getClientIp } from '~/server/clientIp';
import {
  MobileAuthError,
  createMobileSession,
  mobileAuthRoute,
  parseInput,
} from '~/server/mobileAuth';
import { MAX_PASSWORD_LENGTH, checkPassword } from '~/server/theboxPassword';

const bodySchema = z.object({
  email: z.string().max(320),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

/** TheBox fork: POST /api/mobile/auth/password, email + password for an app session. */
export default mobileAuthRoute('POST', async (req, res) => {
  const { email, password } = parseInput(bodySchema, req.body);
  const result = await checkPassword(email, password, getClientIp(req));

  if (!result.ok) {
    if ('rate_limited' === result.reason) {
      const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
      throw new MobileAuthError(
        429,
        `Too many attempts. Try again in ${minutes} minute${1 === minutes ? '' : 's'}.`,
        result.retryAfterSeconds,
      );
    }
    throw new MobileAuthError(401, 'Wrong email or password.');
  }

  res.status(200).json(await createMobileSession(result.userId));
});
