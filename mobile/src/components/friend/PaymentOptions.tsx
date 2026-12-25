import React from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Share } from 'react-native';

import { hasPaymentHandles, paypalLink, venmoLink, type PaymentHandles } from '~/lib/paymentLinks';

import { ListRow, Section, toast } from '@/components/ui';

import { PaymentIcon } from './PaymentIcon';

const open = (url: string, failed: string) => {
  Linking.openURL(url).catch(() => toast.error(failed));
};

/**
 * TheBox fork: a friend's Venmo, PayPal and Zelle, on the friend screen. Venmo and PayPal open the
 * app (or website) with what you owe them filled in, when you owe them in USD. Zelle has no link
 * format, so it opens the share sheet to copy their phone or email.
 */
export const PaymentOptions: React.FC<{
  handles: PaymentHandles;
  /** What you owe them in USD, in dollars, if anything. */
  owedUsd?: number;
  note?: string;
}> = ({ handles, owedUsd, note }) => {
  const { t } = useTranslation();

  if (!hasPaymentHandles(handles)) {
    return null;
  }

  const failed = t('payment.open_failed');

  return (
    <Section header={t('payment.title')}>
      {handles.venmoUsername ? (
        <ListRow
          title="Venmo"
          subtitle={`@${handles.venmoUsername}`}
          left={<PaymentIcon brand="venmo" size={24} />}
          accessory="chevron"
          onPress={() => open(venmoLink(handles.venmoUsername!, owedUsd, note), failed)}
        />
      ) : null}
      {handles.paypalUsername ? (
        <ListRow
          title="PayPal"
          subtitle={`paypal.me/${handles.paypalUsername}`}
          left={<PaymentIcon brand="paypal" size={24} />}
          accessory="chevron"
          onPress={() => open(paypalLink(handles.paypalUsername!, owedUsd), failed)}
        />
      ) : null}
      {handles.zelleContact ? (
        <ListRow
          title="Zelle"
          subtitle={handles.zelleContact}
          left={<PaymentIcon brand="zelle" size={24} />}
          onPress={() => {
            Share.share({ message: handles.zelleContact! }).catch(console.warn);
          }}
        />
      ) : null}
    </Section>
  );
};
