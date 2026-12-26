import React from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { api } from '~/utils/api';

/** TheBox fork: the group's "Simplify debts" setting. Every balance changes with it. */
export const GroupSimplifyDebts: React.FC<{ group: { id: number; simplifyDebts: boolean } }> = ({
  group,
}) => {
  const { t } = useTranslation();
  const utils = api.useUtils();
  const mutation = api.group.setSimplifyDebts.useMutation({
    // Friend and group balances all move, so refresh everything.
    onSuccess: () => void utils.invalidate(),
    onError: (error) => toast.error(error.message),
  });
  const checked = mutation.isLoading
    ? mutation.variables?.simplifyDebts ?? group.simplifyDebts
    : group.simplifyDebts;

  return (
    <div className="mt-8">
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span className="font-semibold">{t('group.simplify_debts')}</span>
        <input
          type="checkbox"
          className="h-5 w-5 accent-primary"
          checked={checked}
          disabled={mutation.isLoading}
          onChange={(event) =>
            mutation.mutate({ groupId: group.id, simplifyDebts: event.target.checked })
          }
        />
      </label>
      <p className="mt-1 text-sm text-gray-500">{t('group.simplify_debts_hint')}</p>
    </div>
  );
};
