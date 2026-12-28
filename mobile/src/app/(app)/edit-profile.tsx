import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, type TextInputInstance, View } from 'react-native';

import { useCurrentUser } from '@/components/expense';
import {
  PaymentHandleInputs,
  fromHandleValues,
  handleValuesEqual,
  toHandleValues,
} from '@/components/friend/PaymentHandleInputs';
import { Avatar, Button, Input, ModalHeader, Section, Text, icons, toast } from '@/components/ui';
import { useToastAfterClose } from '@/components/ui/useToastAfterClose';
import { api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { goBackOr, useConfirmDiscard } from '@/lib/navigation';
import { runGuarded } from '@/lib/submitGuard';
import { useSubmitGuard } from '@/lib/useSubmitGuard';
import { colors, spacing } from '@/theme/tokens';

const MIN_PASSWORD_LENGTH = 8;

/** Port of the web's src/components/Account/UpdateDetails.tsx, as a modal form like Contacts' edit. */
const EditProfile = () => {
  const { t } = useTranslation();
  const afterClose = useToastAfterClose();
  const user = useCurrentUser();
  const utils = api.useUtils();
  const updateDetails = api.user.updateUserDetail.useMutation();
  const savedName = user?.name ?? '';
  const [name, setName] = useState(savedName);
  const nameRef = useRef<TextInputInstance>(null);
  const submitGuard = useSubmitGuard();
  // TheBox fork: own Venmo / PayPal / Zelle
  const paymentQuery = api.user.getMyPaymentInfo.useQuery();
  const savedHandles = toHandleValues(paymentQuery.data);
  // Null until edited, so the saved values show once they load.
  const [editedHandles, setEditedHandles] = useState<typeof savedHandles | null>(null);
  const handles = editedHandles ?? savedHandles;
  // TheBox fork: sign-in password (empty keeps the current one)
  const passwordQuery = api.user.hasPassword.useQuery();
  const setPasswordMutation = api.user.setPassword.useMutation();
  const [password, setPassword] = useState('');
  const trimmed = name.trim();
  const handlesDirty = !!editedHandles && !handleValuesEqual(editedHandles, savedHandles);
  const isDirty = trimmed !== savedName.trim() || handlesDirty || '' !== password;
  const allowClose = useConfirmDiscard(isDirty && !updateDetails.isLoading);

  const submit = async () => {
    if (!trimmed) {
      showMessage(t('common.cant_save'), t('account.name_missing'), t('common.ok'), () =>
        nameRef.current?.focus(),
      );
      return false;
    }

    if ('' !== password && password.length < MIN_PASSWORD_LENGTH) {
      showMessage(t('common.cant_save'), t('account.password_too_short'), t('common.ok'));
      return false;
    }

    // Nothing changed: Save just closes, like Done.
    if (!isDirty) {
      goBackOr('/account');
      return true;
    }

    try {
      await updateDetails.mutateAsync({
        name: trimmed,
        ...(handlesDirty ? fromHandleValues(handles) : {}),
      });
    } catch (error) {
      console.warn(error);
      toast.error(t('account.details_failed'));
      return false;
    }

    if ('' !== password) {
      try {
        await setPasswordMutation.mutateAsync({ password });
      } catch (error) {
        // The details are already saved; only the password failed
        console.warn(error);
        await utils.user.me.invalidate().catch(console.warn);
        toast.error(t('account.password_failed'));
        return false;
      }
    }

    // Saved: a failed refresh shouldn't keep the screen open.
    await Promise.all([
      utils.user.me.invalidate(),
      utils.user.getMyPaymentInfo.invalidate(),
      utils.user.hasPassword.invalidate(),
    ]).catch(console.warn);
    const message = t('account.details_updated');
    afterClose(() => toast.success(message));
    allowClose();
    goBackOr('/account');
    return true;
  };

  // Guarded so a second tap before the next render is ignored. Any failure makes Save work again.
  const save = () =>
    void runGuarded(submitGuard, submit, (error) => {
      console.warn(error);
      toast.error(t('common.something_went_wrong'));
    });

  return (
    // The scroll view comes first, so it scrolls under the header.
    <>
      <ScrollView
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View style={styles.profile}>
          <Avatar
            id={user?.id ?? 0}
            name={user?.name}
            email={user?.email}
            image={user?.image}
            size={56}
          />
          {user?.email ? (
            <Text
              variant="subheadline"
              color="secondaryLabel"
              style={styles.email}
              numberOfLines={2}
            >
              {user.email}
            </Text>
          ) : null}
        </View>
        <Section header={t('account.name_label')}>
          <Input
            ref={nameRef}
            inline
            placeholder={t('account.name_placeholder')}
            value={name}
            onChangeText={setName}
            autoFocus
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="done"
            maxLength={100}
            onSubmitEditing={save}
            accessibilityLabel={t('account.name_label')}
          />
        </Section>
        <PaymentHandleInputs
          values={handles}
          onChange={setEditedHandles}
          footer={t('payment.profile_footer')}
        />
        <Section
          header={t('account.password_label')}
          footer={passwordQuery.data ? t('account.password_set_hint') : t('account.password_hint')}
        >
          <Input
            inline
            placeholder={t('account.password_placeholder')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={200}
            accessibilityLabel={t('account.password_label')}
          />
        </Section>
        {passwordQuery.data ? (
          <View style={styles.removePassword}>
            <Button
              variant="plain"
              title={t('account.password_remove')}
              disabled={setPasswordMutation.isLoading}
              onPress={async () => {
                try {
                  await setPasswordMutation.mutateAsync({ password: null });
                  await utils.user.hasPassword.invalidate();
                  toast.success(t('account.password_removed'));
                } catch (error) {
                  console.warn(error);
                  toast.error(t('account.details_failed'));
                }
              }}
            />
          </View>
        ) : null}
      </ScrollView>
      <ModalHeader
        title={t('account.edit_details')}
        onCancel={() => goBackOr('/account')}
        confirm={{
          label: t('account.save'),
          icon: icons.check,
          loading: updateDetails.isLoading,
          onPress: save,
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  email: { flex: 1 },
  removePassword: { paddingHorizontal: spacing[4], paddingBottom: spacing[6] },
});

export default EditProfile;
