import { Pencil } from 'lucide-react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { api } from '~/utils/api';

import { Button } from '../ui/button';
import { AppDrawer } from '../ui/drawer';
import { Input } from '../ui/input';
import {
  type HandleValues,
  PaymentHandleFields,
  fromHandleValues,
  toHandleValues,
} from './PaymentHandleFields';

type Friend = {
  id: number;
  name: string | null;
  email: string | null;
  venmoUsername?: string | null;
  paypalUsername?: string | null;
  zelleContact?: string | null;
};

/**
 * TheBox fork: edit a friend's name, email and payment handles (port of the app's edit-friend
 * screen). Only shown for friends who have never signed in; the server checks too.
 */
export const EditFriend: React.FC<{ friend: Friend; onSaved?: () => void }> = ({
  friend,
  onSaved,
}) => {
  const { t } = useTranslation();
  const utils = api.useUtils();
  const updateFriend = api.user.updateFriend.useMutation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [handles, setHandles] = useState<HandleValues>(toHandleValues());

  const reset = () => {
    setName(friend.name ?? '');
    setEmail(friend.email ?? '');
    setHandles(toHandleValues(friend));
  };

  const save = async () => {
    if (!name.trim()) {
      toast.error(t('account.name_required'));
      return;
    }
    try {
      await updateFriend.mutateAsync({
        friendId: friend.id,
        name: name.trim(),
        email: email.trim() || null,
        ...fromHandleValues(handles),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('friend_edit.failed'));
      return;
    }
    await utils.user.invalidate().catch(console.error);
    toast.success(t('friend_edit.saved'), { duration: 1500 });
    setOpen(false);
    onSaved?.();
  };

  return (
    <AppDrawer
      trigger={
        <Button variant="ghost" className="h-11 w-full justify-start gap-3 px-3 hover:bg-accent">
          <Pencil size={18} /> {t('friend_edit.title')}
        </Button>
      }
      onTriggerClick={() => {
        reset();
        setOpen(true);
      }}
      open={open}
      onOpenChange={setOpen}
      onClose={() => setOpen(false)}
      leftAction={t('common.close')}
      title={t('friend_edit.title')}
      className="h-[85vh]"
      actionTitle={t('common.save')}
      actionDisabled={updateFriend.isLoading}
      shouldCloseOnAction={false}
      actionOnClick={() => void save()}
    >
      <div className="mt-4 flex flex-col gap-6">
        <Input
          className="text-lg"
          placeholder={t('account.name_placeholder')}
          aria-label={t('account.name_placeholder')}
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex flex-col gap-2">
          <Input
            className="text-lg"
            type="email"
            placeholder={t('friend_edit.email_placeholder')}
            aria-label={t('friend_edit.email_placeholder')}
            autoCapitalize="none"
            maxLength={320}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <p className="text-sm text-muted-foreground">{t('friend_edit.email_hint')}</p>
        </div>
        <PaymentHandleFields values={handles} onChange={setHandles} />
      </div>
    </AppDrawer>
  );
};
