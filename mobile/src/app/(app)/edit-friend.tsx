import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, type TextInputInstance } from 'react-native';

import {
  PaymentHandleInputs,
  fromHandleValues,
  handleValuesEqual,
  toHandleValues,
} from '@/components/friend/PaymentHandleInputs';
import { FullScreenSpinner, Input, ModalHeader, Section, icons, toast } from '@/components/ui';
import { useToastAfterClose } from '@/components/ui/useToastAfterClose';
import { api } from '@/lib/api';
import { showMessage } from '@/lib/dialogs';
import { goBackOr, useConfirmDiscard } from '@/lib/navigation';
import { runGuarded } from '@/lib/submitGuard';
import { useSubmitGuard } from '@/lib/useSubmitGuard';
import { colors } from '@/theme/tokens';

/**
 * TheBox fork: edit a friend's name, email and payment handles. Only friends who have never signed
 * in can be edited (the friend screen hides the action otherwise, and the server checks too).
 */
const EditFriend = () => {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ friendId?: string }>();
  const friendId = Number(params.friendId);
  const enabled = Number.isInteger(friendId) && 0 < friendId;
  const afterClose = useToastAfterClose();
  const utils = api.useUtils();
  const friendQuery = api.user.getFriend.useQuery({ friendId }, { enabled });
  const updateFriend = api.user.updateFriend.useMutation();
  const friend = friendQuery.data;
  const back = `/balances/${friendId}`;

  // Null until edited, so the friend's saved values show once they load.
  const [editedName, setName] = useState<string | null>(null);
  const [editedEmail, setEmail] = useState<string | null>(null);
  const [editedHandles, setHandles] = useState<ReturnType<typeof toHandleValues> | null>(null);
  const name = editedName ?? friend?.name ?? '';
  const email = editedEmail ?? friend?.email ?? '';
  const handles = editedHandles ?? toHandleValues(friend);
  const loaded = !!friend;
  const nameRef = useRef<TextInputInstance>(null);
  const submitGuard = useSubmitGuard();

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const isDirty =
    loaded &&
    (trimmedName !== (friend?.name ?? '').trim() ||
      trimmedEmail !== (friend?.email ?? '') ||
      !handleValuesEqual(handles, toHandleValues(friend)));
  const allowClose = useConfirmDiscard(isDirty && !updateFriend.isLoading);

  const submit = async () => {
    if (!trimmedName) {
      showMessage(t('common.cant_save'), t('account.name_missing'), t('common.ok'), () =>
        nameRef.current?.focus(),
      );
      return false;
    }
    if (!isDirty) {
      goBackOr(back);
      return true;
    }
    try {
      await updateFriend.mutateAsync({
        friendId,
        name: trimmedName,
        email: trimmedEmail || null,
        ...fromHandleValues(handles),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.something_went_wrong'));
      return false;
    }
    await utils.user.invalidate().catch(console.warn);
    const message = t('friend_edit.saved');
    afterClose(() => toast.success(message));
    allowClose();
    goBackOr(back);
    return true;
  };

  const save = () =>
    void runGuarded(submitGuard, submit, (error) => {
      console.warn(error);
      toast.error(t('common.something_went_wrong'));
    });

  if (!loaded) {
    return <FullScreenSpinner grouped />;
  }

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <Section header={t('account.name_label')}>
          <Input
            ref={nameRef}
            inline
            placeholder={t('account.name_placeholder')}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            maxLength={100}
            accessibilityLabel={t('account.name_label')}
          />
        </Section>
        <Section header={t('friend_edit.email')} footer={t('friend_edit.email_footer')}>
          <Input
            inline
            placeholder={t('auth.email_placeholder')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={320}
            accessibilityLabel={t('friend_edit.email')}
          />
        </Section>
        <PaymentHandleInputs values={handles} onChange={setHandles} />
      </ScrollView>
      <ModalHeader
        title={t('friend_edit.title')}
        onCancel={() => goBackOr(back)}
        confirm={{
          label: t('account.save'),
          icon: icons.check,
          loading: updateFriend.isLoading,
          onPress: save,
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.groupedBackground },
});

export default EditFriend;
