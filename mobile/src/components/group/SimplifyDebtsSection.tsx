import React from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from 'react-native';

import { ListRow, Section, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { colors } from '@/theme/tokens';

/** TheBox fork: the group's "Simplify debts" switch. Every balance changes with it. */
export const SimplifyDebtsSection = ({
  group,
}: {
  group: { id: number; simplifyDebts: boolean };
}) => {
  const { t } = useTranslation();
  const utils = api.useUtils();
  const mutation = api.group.setSimplifyDebts.useMutation({
    // Friend and group balances all move, so refresh everything.
    onSuccess: () => void utils.invalidate(),
    onError: (error: { message: string }) => toast.error(error.message),
  });
  const value = mutation.isLoading
    ? (mutation.variables?.simplifyDebts ?? group.simplifyDebts)
    : group.simplifyDebts;

  return (
    <Section footer={t('simplify_debts.hint')}>
      <ListRow
        title={t('simplify_debts.title')}
        right={
          <Switch
            value={value}
            onValueChange={(simplifyDebts) =>
              mutation.mutate({ groupId: group.id, simplifyDebts })
            }
            disabled={mutation.isLoading}
            trackColor={{ true: colors.tint }}
            accessibilityLabel={t('simplify_debts.title')}
          />
        }
      />
    </Section>
  );
};
