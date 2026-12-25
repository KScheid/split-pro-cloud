/**
 * TheBox fork: Venmo / PayPal / Zelle handles for the current user and their friends.
 *
 * Handles are stored as typed by the user after light clean-up (see normalize*), and turned
 * into links here. Venmo and PayPal links open the installed app on Android when it is present,
 * otherwise the website. Zelle has no public link format, so it is shown for copying only.
 */

export interface PaymentHandles {
  venmoUsername?: string | null;
  paypalUsername?: string | null;
  zelleContact?: string | null;
}

const MAX_HANDLE_LENGTH = 100;

const clean = (value: string | null | undefined) => {
  const trimmed = (value ?? '').trim().slice(0, MAX_HANDLE_LENGTH);
  return '' === trimmed ? null : trimmed;
};

/** Accepts "@name", "name" or a venmo.com/u/name link and keeps "name". */
export const normalizeVenmo = (value: string | null | undefined) => {
  const cleaned = clean(value);
  if (!cleaned) {
    return null;
  }
  const fromUrl = /venmo\.com\/(?:u\/)?([^/?#\s]+)/i.exec(cleaned)?.[1];
  return clean((fromUrl ?? cleaned).replace(/^@+/, ''));
};

/** Accepts "name", "@name" or a paypal.me/name link and keeps "name". */
export const normalizePaypal = (value: string | null | undefined) => {
  const cleaned = clean(value);
  if (!cleaned) {
    return null;
  }
  const fromUrl = /paypal\.me\/([^/?#\s]+)/i.exec(cleaned)?.[1];
  return clean((fromUrl ?? cleaned).replace(/^@+/, ''));
};

/** Zelle uses a phone number or an email address; keep it as typed. */
export const normalizeZelle = (value: string | null | undefined) => clean(value);

export const normalizePaymentHandles = (handles: PaymentHandles) => ({
  ...(undefined !== handles.venmoUsername && {
    venmoUsername: normalizeVenmo(handles.venmoUsername),
  }),
  ...(undefined !== handles.paypalUsername && {
    paypalUsername: normalizePaypal(handles.paypalUsername),
  }),
  ...(undefined !== handles.zelleContact && { zelleContact: normalizeZelle(handles.zelleContact) }),
});

export const hasPaymentHandles = (handles: PaymentHandles | null | undefined) =>
  Boolean(handles?.venmoUsername ?? handles?.paypalUsername ?? handles?.zelleContact);

/** Amount as a plain decimal string ("12.50"), or undefined to leave the amount empty. */
const formatAmount = (amount?: number) =>
  undefined !== amount && Number.isFinite(amount) && 0 < amount ? amount.toFixed(2) : undefined;

export const venmoLink = (username: string, amount?: number, note?: string) => {
  const formatted = formatAmount(amount);
  if (!formatted) {
    return `https://venmo.com/u/${encodeURIComponent(username)}`;
  }
  const params = new URLSearchParams({
    txn: 'pay',
    audience: 'private',
    recipients: username,
    amount: formatted,
  });
  if (note) {
    params.set('note', note);
  }
  return `https://venmo.com/?${params.toString()}`;
};

export const paypalLink = (username: string, amount?: number, currency = 'USD') => {
  const formatted = formatAmount(amount);
  const base = `https://paypal.me/${encodeURIComponent(username)}`;
  return formatted ? `${base}/${formatted}${currency}` : base;
};
