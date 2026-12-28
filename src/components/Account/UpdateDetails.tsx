import React, { useState } from 'react';
import { AppDrawer } from '../ui/drawer';
import { ChevronRight, MessageSquare, Pencil } from 'lucide-react';
import { api } from '~/utils/api';
import { Textarea } from '../ui/textarea';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormMessage } from '../ui/form';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import {
  type HandleValues,
  PaymentHandleFields,
  fromHandleValues,
  handleValuesEqual,
  toHandleValues,
} from '../Friend/PaymentHandleFields';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

const MIN_PASSWORD_LENGTH = 8;

const detailsSchema = z.object({
  name: z
    .string({ required_error: 'account.name_required' })
    .min(1, { message: 'account.name_required' }),
  // TheBox fork: empty keeps the current password
  password: z
    .string()
    .refine((value) => '' === value || MIN_PASSWORD_LENGTH <= value.length, {
      message: 'account.password_too_short',
    })
    .optional(),
});

export const UpdateDetails: React.FC<{ defaultName: string }> = ({ defaultName }) => {
  const { t } = useTranslation();
  const updateDetailsMutation = api.user.updateUserDetail.useMutation();
  const passwordQuery = api.user.hasPassword.useQuery();
  // TheBox fork: own Venmo / PayPal / Zelle. Null until edited, so the saved values show once loaded.
  const paymentQuery = api.user.getMyPaymentInfo.useQuery();
  const [editedHandles, setEditedHandles] = useState<HandleValues | null>(null);
  const savedHandles = toHandleValues(paymentQuery.data);
  const handles = editedHandles ?? savedHandles;
  const setPasswordMutation = api.user.setPassword.useMutation();
  const [updateDetailsOpen, setUpdateDetailsOpen] = useState(false);

  const detailForm = useForm<z.infer<typeof detailsSchema>>({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      name: defaultName,
      password: '',
    },
  });

  const utils = api.useUtils();

  async function onGroupSubmit(values: z.infer<typeof detailsSchema>) {
    try {
      const handlesDirty = !!editedHandles && !handleValuesEqual(editedHandles, savedHandles);
      await updateDetailsMutation.mutateAsync({
        name: values.name,
        ...(handlesDirty ? fromHandleValues(handles) : {}),
      });
      if (handlesDirty) {
        setEditedHandles(null);
        utils.user.getMyPaymentInfo.invalidate().catch(console.error);
      }
      if (values.password) {
        try {
          await setPasswordMutation.mutateAsync({ password: values.password });
        } catch (error) {
          // The name is already saved; only the password failed
          toast.error(t('account.password_failed'));
          console.error(error);
          return;
        }
        detailForm.setValue('password', '');
        utils.user.hasPassword.invalidate().catch(console.error);
      }
      toast.success(t('account.details_updated'), { duration: 1500 });
      utils.user.me.refetch().catch(console.error);
    } catch (error) {
      toast.error(t('account.details_failed'));

      console.error(error);
    }
    setUpdateDetailsOpen(false);
  }

  return (
    <AppDrawer
      trigger={<Pencil className="h-5 w-5" />}
      onTriggerClick={() => setUpdateDetailsOpen(true)}
      open={updateDetailsOpen}
      onClose={() => setUpdateDetailsOpen(false)}
      onOpenChange={(open) => setUpdateDetailsOpen(open)}
      leftAction={t('common.close')}
      title={t('account.edit_details')}
      className="h-[80vh]"
      actionTitle={t('common.save')}
      actionOnClick={async () => {
        await detailForm.handleSubmit(onGroupSubmit)();
      }}
    >
      <div>
        <Form {...detailForm}>
          <form
            onSubmit={detailForm.handleSubmit(onGroupSubmit)}
            className="mt-4 flex w-full items-start gap-4"
          >
            <FormField
              control={detailForm.control}
              name="name"
              render={({ field }) => (
                <FormItem className="w-full">
                  <FormControl>
                    <Input
                      className="text-lg"
                      placeholder={t('account.name_placeholder')}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
          <div className="mt-6">
            <PaymentHandleFields
              values={handles}
              onChange={setEditedHandles}
              hint={t('payment.profile_hint')}
            />
          </div>
          <div className="mt-6">
            <FormField
              control={detailForm.control}
              name="password"
              render={({ field }) => (
                <FormItem className="w-full">
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete="new-password"
                      className="text-lg"
                      placeholder={t('account.password_placeholder')}
                      {...field}
                    />
                  </FormControl>
                  <p className="text-sm text-muted-foreground">
                    {passwordQuery.data
                      ? t('account.password_set_hint')
                      : t('account.password_hint')}
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
            {passwordQuery.data ? (
              <Button
                variant="link"
                className="px-0 text-destructive"
                disabled={setPasswordMutation.isLoading}
                onClick={async () => {
                  try {
                    await setPasswordMutation.mutateAsync({ password: null });
                    await utils.user.hasPassword.invalidate();
                    toast.success(t('account.password_removed'), { duration: 1500 });
                  } catch (error) {
                    toast.error(t('account.details_failed'));
                    console.error(error);
                  }
                }}
              >
                {t('account.password_remove')}
              </Button>
            ) : null}
          </div>
        </Form>
      </div>
    </AppDrawer>
  );
};
