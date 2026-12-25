import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { type PaymentHandles } from '~/lib/paymentLinks';

import { Input, Section } from '@/components/ui';
import { spacing } from '@/theme/tokens';

import { PaymentIcon } from './PaymentIcon';

export interface PaymentHandleValues {
  venmoUsername: string;
  paypalUsername: string;
  zelleContact: string;
}

export const toHandleValues = (handles?: PaymentHandles | null): PaymentHandleValues => ({
  venmoUsername: handles?.venmoUsername ?? '',
  paypalUsername: handles?.paypalUsername ?? '',
  zelleContact: handles?.zelleContact ?? '',
});

/** Blank fields become null, so the server clears them. */
export const fromHandleValues = (values: PaymentHandleValues) => ({
  venmoUsername: values.venmoUsername.trim() || null,
  paypalUsername: values.paypalUsername.trim() || null,
  zelleContact: values.zelleContact.trim() || null,
});

export const handleValuesEqual = (a: PaymentHandleValues, b: PaymentHandleValues) =>
  a.venmoUsername.trim() === b.venmoUsername.trim() &&
  a.paypalUsername.trim() === b.paypalUsername.trim() &&
  a.zelleContact.trim() === b.zelleContact.trim();

/** TheBox fork: Venmo / PayPal / Zelle fields, for your profile and for editing a friend. */
export const PaymentHandleInputs: React.FC<{
  values: PaymentHandleValues;
  onChange: (values: PaymentHandleValues) => void;
  footer?: string;
}> = ({ values, onChange, footer }) => {
  const { t } = useTranslation();
  const field =
    (key: keyof PaymentHandleValues) =>
    (value: string): void =>
      onChange({ ...values, [key]: value });

  return (
    <Section header={t('payment.title')} footer={footer}>
      <View style={styles.row}>
        <PaymentIcon brand="venmo" />
        <View style={styles.input}>
          <Input
            inline
            placeholder={t('payment.venmo_placeholder')}
            value={values.venmoUsername}
            onChangeText={field('venmoUsername')}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
            accessibilityLabel="Venmo"
          />
        </View>
      </View>
      <View style={styles.row}>
        <PaymentIcon brand="paypal" />
        <View style={styles.input}>
          <Input
            inline
            placeholder={t('payment.paypal_placeholder')}
            value={values.paypalUsername}
            onChangeText={field('paypalUsername')}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
            accessibilityLabel="PayPal"
          />
        </View>
      </View>
      <View style={styles.row}>
        <PaymentIcon brand="zelle" />
        <View style={styles.input}>
          <Input
            inline
            placeholder={t('payment.zelle_placeholder')}
            value={values.zelleContact}
            onChangeText={field('zelleContact')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            maxLength={100}
            accessibilityLabel="Zelle"
          />
        </View>
      </View>
    </Section>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingStart: spacing[4] },
  input: { flex: 1 },
});
