import { ChevronRight, Copy } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { type PaymentHandles, hasPaymentHandles, paypalLink, venmoLink } from '~/lib/paymentLinks';

const row = 'flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-accent';

/**
 * TheBox fork: a friend's Venmo, PayPal and Zelle on their page (port of the app's
 * PaymentOptions). Venmo and PayPal open with what you owe them filled in, when you owe them in
 * USD. Zelle has no link format, so it copies their phone or email.
 */
export const PaymentOptions: React.FC<{
  handles: PaymentHandles;
  /** What you owe them in USD, in dollars, if anything. */
  owedUsd?: number;
}> = ({ handles, owedUsd }) => {
  const { t } = useTranslation();

  if (!hasPaymentHandles(handles)) {
    return null;
  }

  return (
    <div className="mx-4 mt-3 overflow-hidden rounded-2xl bg-secondary">
      <p className="px-4 pb-1 pt-3 text-sm text-muted-foreground">{t('payment.title')}</p>
      {handles.venmoUsername ? (
        <a
          className={row}
          href={venmoLink(handles.venmoUsername, owedUsd, 'SplitPro')}
          target="_blank"
          rel="noreferrer"
        >
          <span>
            Venmo <span className="text-muted-foreground">@{handles.venmoUsername}</span>
          </span>
          <ChevronRight size={18} className="text-muted-foreground" />
        </a>
      ) : null}
      {handles.paypalUsername ? (
        <a
          className={row}
          href={paypalLink(handles.paypalUsername, owedUsd)}
          target="_blank"
          rel="noreferrer"
        >
          <span>
            PayPal <span className="text-muted-foreground">paypal.me/{handles.paypalUsername}</span>
          </span>
          <ChevronRight size={18} className="text-muted-foreground" />
        </a>
      ) : null}
      {handles.zelleContact ? (
        <button
          type="button"
          className={row}
          onClick={() => {
            navigator.clipboard
              .writeText(handles.zelleContact!)
              .then(() => toast.success(t('payment.copied'), { duration: 1500 }))
              .catch(() => toast.error(t('payment.copy_failed')));
          }}
        >
          <span>
            Zelle <span className="text-muted-foreground">{handles.zelleContact}</span>
          </span>
          <Copy size={16} className="text-muted-foreground" />
        </button>
      ) : null}
    </div>
  );
};
