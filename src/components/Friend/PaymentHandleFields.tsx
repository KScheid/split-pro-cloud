import React from 'react';
import { useTranslation } from 'react-i18next';

import { Input } from '../ui/input';

/** TheBox fork: Venmo / PayPal / Zelle, as typed (the server cleans them up). */
export type HandleValues = { venmoUsername: string; paypalUsername: string; zelleContact: string };

export const toHandleValues = (
  handles?: {
    venmoUsername?: string | null;
    paypalUsername?: string | null;
    zelleContact?: string | null;
  } | null,
): HandleValues => ({
  venmoUsername: handles?.venmoUsername ?? '',
  paypalUsername: handles?.paypalUsername ?? '',
  zelleContact: handles?.zelleContact ?? '',
});

/** Empty fields clear the handle. */
export const fromHandleValues = (values: HandleValues) => ({
  venmoUsername: values.venmoUsername.trim() || null,
  paypalUsername: values.paypalUsername.trim() || null,
  zelleContact: values.zelleContact.trim() || null,
});

export const handleValuesEqual = (a: HandleValues, b: HandleValues) =>
  a.venmoUsername.trim() === b.venmoUsername.trim() &&
  a.paypalUsername.trim() === b.paypalUsername.trim() &&
  a.zelleContact.trim() === b.zelleContact.trim();

export const PaymentHandleFields: React.FC<{
  values: HandleValues;
  onChange: (values: HandleValues) => void;
  hint?: string;
}> = ({ values, onChange, hint }) => {
  const { t } = useTranslation();
  const field = (key: keyof HandleValues, placeholder: string) => (
    <Input
      className="text-lg"
      placeholder={placeholder}
      aria-label={placeholder}
      autoCapitalize="none"
      autoCorrect="off"
      maxLength={200}
      value={values[key]}
      onChange={(event) => onChange({ ...values, [key]: event.target.value })}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-muted-foreground">{t('payment.title')}</p>
      {field('venmoUsername', t('payment.venmo_placeholder'))}
      {field('paypalUsername', t('payment.paypal_placeholder'))}
      {field('zelleContact', t('payment.zelle_placeholder'))}
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
};
