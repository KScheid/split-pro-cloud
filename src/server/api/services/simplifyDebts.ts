/**
 * TheBox fork: "Simplify debts" for a group.
 *
 * Balances stay precomputed. For a group that simplifies, its `GroupBalance` rows hold the
 * fewest payments that settle the group instead of who owes whom expense by expense, and the
 * friend `Balance` rows include the same change, so every reader (web, apps, REST API, MCP,
 * settle up) shows the simplified amounts without knowing about it.
 *
 * `GroupBalance.simplifyAdjustment` records how much of each row came from simplifying, so the
 * group's own balances are always `amount - simplifyAdjustment`. Every change that moves a
 * group's own balances calls `resimplifyGroups` afterwards, which recomputes the payments and
 * applies only the difference.
 */
import { type Prisma } from '@prisma/client';

type Pair = { userId: number; friendId: number; currency: string };

const pairKey = ({ userId, friendId, currency }: Pair) => `${currency}:${userId}:${friendId}`;

/**
 * The fewest payments that leave everyone with the same total: each round the person owed the
 * most is paid by the person who owes the most. `net` is what each person is owed (negative: owes).
 * Returns `[creditor, debtor, amount]`.
 */
export const simplifyNets = (net: Map<number, number>): [number, number, number][] => {
  const creditors = [...net]
    .filter(([, amount]) => 0 < amount)
    .map(([id, amount]) => ({ id, amount }));
  const debtors = [...net]
    .filter(([, amount]) => 0 > amount)
    .map(([id, amount]) => ({ id, amount: -amount }));
  const byAmount = (a: { id: number; amount: number }, b: { id: number; amount: number }) =>
    b.amount - a.amount || a.id - b.id;
  const payments: [number, number, number][] = [];

  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const amount = Math.min(creditor.amount, debtor.amount);
    payments.push([creditor.id, debtor.id, amount]);
    creditor.amount -= amount;
    debtor.amount -= amount;
    if (0 === creditor.amount) {
      creditors.shift();
    }
    if (0 === debtor.amount) {
      debtors.shift();
    }
  }

  return payments;
};

/** Recomputes the stored balances of these groups for their current "Simplify debts" setting. */
export const resimplifyGroups = async (tx: Prisma.TransactionClient, groupIds: number[]) => {
  for (const groupId of [...new Set(groupIds)].sort((a, b) => a - b)) {
    await resimplifyGroup(tx, groupId);
  }
};

const resimplifyGroup = async (tx: Prisma.TransactionClient, groupId: number) => {
  const group = await tx.group.findUnique({
    where: { id: groupId },
    select: { simplifyDebts: true },
  });
  if (!group) {
    return;
  }

  const rows = await tx.groupBalance.findMany({ where: { groupId } });
  if (!group.simplifyDebts && rows.every((row) => 0 === row.simplifyAdjustment)) {
    return;
  }

  const stored = new Map<string, { amount: number; adjustment: number }>();
  const raw = new Map<string, number>();
  const pairs = new Map<string, Pair>();
  for (const row of rows) {
    const pair = { userId: row.userId, friendId: row.firendId, currency: row.currency };
    const key = pairKey(pair);
    pairs.set(key, pair);
    stored.set(key, { amount: row.amount, adjustment: row.simplifyAdjustment });
    raw.set(key, row.amount - row.simplifyAdjustment);
  }

  // What the balances should be: the group's own balances, or the simplified payments.
  const target = new Map<string, number>();
  if (group.simplifyDebts) {
    const nets = new Map<string, Map<number, number>>();
    for (const [key, amount] of raw) {
      const { userId, currency } = pairs.get(key)!;
      const net = nets.get(currency) ?? new Map<number, number>();
      net.set(userId, (net.get(userId) ?? 0) + amount);
      nets.set(currency, net);
    }
    for (const [currency, net] of nets) {
      for (const [creditor, debtor, amount] of simplifyNets(net)) {
        const owed = { userId: creditor, friendId: debtor, currency };
        const owes = { userId: debtor, friendId: creditor, currency };
        pairs.set(pairKey(owed), owed);
        pairs.set(pairKey(owes), owes);
        target.set(pairKey(owed), amount);
        target.set(pairKey(owes), -amount);
      }
    }
  } else {
    raw.forEach((amount, key) => target.set(key, amount));
  }

  for (const [key, pair] of pairs) {
    const current = stored.get(key) ?? { amount: 0, adjustment: 0 };
    const rawAmount = raw.get(key) ?? 0;
    const adjustment = (target.get(key) ?? 0) - rawAmount;
    const diff = adjustment - current.adjustment;
    if (0 === diff) {
      continue;
    }

    await tx.groupBalance.upsert({
      where: {
        groupId_currency_firendId_userId: {
          groupId,
          currency: pair.currency,
          userId: pair.userId,
          firendId: pair.friendId,
        },
      },
      create: {
        groupId,
        currency: pair.currency,
        userId: pair.userId,
        firendId: pair.friendId,
        amount: diff,
        simplifyAdjustment: adjustment,
      },
      update: { amount: { increment: diff }, simplifyAdjustment: adjustment },
    });
    await tx.balance.upsert({
      where: {
        userId_currency_friendId: {
          userId: pair.userId,
          currency: pair.currency,
          friendId: pair.friendId,
        },
      },
      create: {
        userId: pair.userId,
        currency: pair.currency,
        friendId: pair.friendId,
        amount: diff,
      },
      update: { amount: { increment: diff } },
    });
  }
};

/** Turns "Simplify debts" on or off for a group and updates its balances. */
export const setGroupSimplifyDebts = async (
  tx: Prisma.TransactionClient,
  groupId: number,
  simplifyDebts: boolean,
) => {
  await tx.group.update({ where: { id: groupId }, data: { simplifyDebts } });
  await resimplifyGroups(tx, [groupId]);
};
