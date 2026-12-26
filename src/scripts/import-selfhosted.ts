/**
 * TheBox fork: one-time copy of data from a self-hosted SplitPro (oss-apps/split-pro v2.x) database
 * into this app's database.
 *
 *   OLD_DATABASE_URL=postgresql://...  node scripts/import-selfhosted.cjs            # dry run
 *   OLD_DATABASE_URL=postgresql://...  node scripts/import-selfhosted.cjs --apply    # write
 *
 * DATABASE_URL (this app's database) comes from the container. The old database is only read.
 *
 * Copies: people (matched by email, so an account you already signed in with is reused), groups and
 * their members, friendships, expenses (not deleted ones) with their split, and expense comments.
 * Expenses go through the app's own insertExpense, so balances are built the same way as when
 * you add an expense in the app. Afterwards it compares every balance with the old database.
 *
 * Not copied: receipt photos, profile pictures, push subscriptions, API keys, bank data, recurring
 * rules (their past expenses are copied as normal expenses; set the rule up again in the app).
 * Groups keep their "Simplify debts" setting.
 * Currency-conversion expenses are copied as exact splits with the same amounts.
 *
 * Refuses to write if this app's database already has expenses, so it can't run twice by mistake.
 */
import { Prisma, PrismaClient, SplitType } from '@prisma/client';

import { insertExpense } from '~/server/api/services/splitService';
import { runBalanceTransaction } from '~/server/api/services/balanceTransaction';
import { setGroupSimplifyDebts, simplifyNets } from '~/server/api/services/simplifyDebts';
import { db } from '~/server/db';
import { CATEGORIES } from '~/lib/categories';

type OldUser = {
  id: number;
  name: string | null;
  email: string | null;
  currency: string;
  deletedAt: Date | null;
};
type OldGroup = {
  id: number;
  publicId: string;
  name: string;
  userId: number;
  defaultCurrency: string | null;
  createdAt: Date;
  archivedAt: Date | null;
  simplifyDebts: boolean;
};
type OldExpense = {
  id: string;
  paidBy: number;
  addedBy: number;
  name: string;
  category: string;
  amount: bigint;
  splitType: string;
  currency: string;
  groupId: number | null;
  expenseDate: Date;
  createdAt: Date;
  updatedAt: Date;
  recurrenceId: number | null;
};
type OldParticipant = { expenseId: string; userId: number; amount: bigint };
type OldNote = {
  expenseId: string;
  note: string;
  createdById: number;
  createdAt: Date;
};
type OldBalance = {
  userId: number;
  friendId: number;
  currency: string;
  amount: bigint;
};

const APPLY = process.argv.includes('--apply');

const KNOWN_CATEGORIES = new Set([
  'general',
  ...Object.entries(CATEGORIES).flatMap(([group, items]) => [
    group,
    ...items.filter((key) => 'other' !== key),
  ]),
]);
/** Old categories this app doesn't have, mapped to the nearest one. */
const CATEGORY_MAP: Record<string, string> = {
  insurance: 'life',
  bicycle: 'travel',
  hotel: 'travel',
};
export const mapCategory = (category: string) => {
  if (KNOWN_CATEGORIES.has(category)) {
    return category;
  }
  return CATEGORY_MAP[category] ?? 'general';
};

const mapSplitType = (splitType: string): SplitType =>
  splitType in SplitType ? (splitType as SplitType) : SplitType.EXACT;

const cents = (value: bigint) => Number(value) / 100;

const log = (...args: unknown[]) => console.log(...args);

const main = async () => {
  const oldUrl = process.env.OLD_DATABASE_URL;
  if (!oldUrl) {
    throw new Error('Set OLD_DATABASE_URL to the old SplitPro database');
  }
  if (oldUrl === process.env.DATABASE_URL) {
    throw new Error('OLD_DATABASE_URL is the same as DATABASE_URL');
  }
  const old = new PrismaClient({ datasourceUrl: oldUrl });

  const q = <T>(sql: string) => old.$queryRawUnsafe<T[]>(sql);

  const expenses = await q<OldExpense>(
    `SELECT id::text AS id, "paidBy", "addedBy", name, category, amount, "splitType"::text AS "splitType",
            currency, "groupId", "expenseDate", "createdAt", "updatedAt", "recurrenceId"
       FROM "Expense" WHERE "deletedAt" IS NULL ORDER BY "createdAt", id`,
  );
  const participants = await q<OldParticipant>(
    `SELECT ep."expenseId"::text AS "expenseId", ep."userId", ep.amount
       FROM "ExpenseParticipant" ep JOIN "Expense" e ON e.id = ep."expenseId"
      WHERE e."deletedAt" IS NULL`,
  );
  const notes = await q<OldNote>(
    `SELECT n."expenseId"::text AS "expenseId", n.note, n."createdById", n."createdAt"
       FROM "ExpenseNote" n JOIN "Expense" e ON e.id = n."expenseId"
      WHERE e."deletedAt" IS NULL ORDER BY n."createdAt"`,
  );
  const groups = await q<OldGroup>(
    `SELECT id, "publicId", name, "userId", "defaultCurrency", "createdAt", "archivedAt", "simplifyDebts" FROM "Group"`,
  );
  const groupUsers = await q<{ groupId: number; userId: number }>(
    `SELECT "groupId", "userId" FROM "GroupUser"`,
  );
  const users = await q<OldUser>(`SELECT id, name, email, currency, "deletedAt" FROM "User"`);

  const participantsByExpense = new Map<string, OldParticipant[]>();
  for (const participant of participants) {
    const list = participantsByExpense.get(participant.expenseId) ?? [];
    list.push(participant);
    participantsByExpense.set(participant.expenseId, list);
  }

  // Only people who appear somewhere: in an expense, a group, or as a group's creator.
  const usedUserIds = new Set<number>();
  expenses.forEach((e) => {
    usedUserIds.add(e.paidBy);
    usedUserIds.add(e.addedBy);
  });
  participants.forEach((p) => usedUserIds.add(p.userId));
  groupUsers.forEach((gu) => usedUserIds.add(gu.userId));
  groups.forEach((g) => usedUserIds.add(g.userId));
  notes.forEach((n) => usedUserIds.add(n.createdById));
  const usedUsers = users.filter((u) => usedUserIds.has(u.id));

  log('Old database:');
  log(`  people ${usedUsers.length}, groups ${groups.length}, group members ${groupUsers.length}`);
  log(`  expenses ${expenses.length}, comments ${notes.length}`);
  const recurring = expenses.filter((e) => null !== e.recurrenceId).length;
  if (recurring) {
    log(`  ${recurring} expenses came from recurring rules: copied as normal expenses`);
  }
  const conversions = expenses.filter((e) => 'CURRENCY_CONVERSION' === e.splitType).length;
  if (conversions) {
    log(`  ${conversions} currency conversions: copied as exact splits`);
  }
  const unknownCategories = [
    ...new Set(expenses.map((e) => e.category).filter((c) => !KNOWN_CATEGORIES.has(c))),
  ];
  if (unknownCategories.length) {
    log(
      `  categories mapped: ${unknownCategories.map((c) => `${c} -> ${mapCategory(c)}`).join(', ')}`,
    );
  }

  const existingExpenses = await db.expense.count();
  if (existingExpenses) {
    throw new Error(
      `This app's database already has ${existingExpenses} expenses. The import only runs into an ` +
        'empty one, so nothing is copied twice.',
    );
  }

  if (!APPLY) {
    log('\nDry run: nothing written. Run again with --apply to copy.');
    await old.$disconnect();
    return;
  }

  // People
  const userMap = new Map<number, number>();
  for (const user of usedUsers) {
    const trimmed = user.email?.trim().toLowerCase();
    const email = trimmed ? trimmed : null;
    const existing = email
      ? await db.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } })
      : null;
    const target =
      existing ??
      (await db.user.create({
        data: { email, name: user.name, currency: user.currency || 'USD' },
      }));
    userMap.set(user.id, target.id);
  }
  const mapUser = (id: number) => {
    const mapped = userMap.get(id);
    if (undefined === mapped) {
      throw new Error(`Old user ${id} is missing`);
    }
    return mapped;
  };
  log(`\nPeople: ${userMap.size} (matched or created)`);

  // Groups and members (archived ones are archived again at the end)
  const groupMap = new Map<number, number>();
  for (const group of groups) {
    const created = await db.group.create({
      data: {
        publicId: group.publicId,
        name: group.name,
        userId: mapUser(group.userId),
        defaultCurrency: group.defaultCurrency ?? 'USD',
        createdAt: group.createdAt,
      },
    });
    groupMap.set(group.id, created.id);
  }
  await db.groupUser.createMany({
    data: groupUsers.map((gu) => ({
      groupId: groupMap.get(gu.groupId)!,
      userId: mapUser(gu.userId),
    })),
    skipDuplicates: true,
  });
  log(`Groups: ${groupMap.size}`);

  // Friendships, both ways, for everyone who shares an expense or a group
  const pairs = new Set<string>();
  const addPeople = (ids: number[]) => {
    for (const a of ids) {
      for (const b of ids) {
        if (a !== b) {
          pairs.add(`${a}:${b}`);
        }
      }
    }
  };
  for (const expense of expenses) {
    addPeople((participantsByExpense.get(expense.id) ?? []).map((p) => mapUser(p.userId)));
  }
  const membersByGroup = new Map<number, number[]>();
  groupUsers.forEach((gu) => {
    const list = membersByGroup.get(gu.groupId) ?? [];
    list.push(mapUser(gu.userId));
    membersByGroup.set(gu.groupId, list);
  });
  membersByGroup.forEach(addPeople);
  await db.friendship.createMany({
    data: [...pairs].map((pair) => {
      const [userId, friendId] = pair.split(':').map(Number);
      return { userId: userId!, friendId: friendId! };
    }),
    skipDuplicates: true,
  });
  log(`Friendships: ${pairs.size / 2}`);

  // Expenses, oldest first
  const expenseMap = new Map<string, string>();
  const fellBack: string[] = [];
  const failed: { id: string; name: string; error: string }[] = [];
  for (const expense of expenses) {
    const parts = participantsByExpense.get(expense.id) ?? [];
    const groupId = null === expense.groupId ? null : groupMap.get(expense.groupId) ?? null;
    const input = {
      paidBy: mapUser(expense.paidBy),
      name: expense.name,
      category: mapCategory(expense.category),
      amount: cents(expense.amount),
      splitType: mapSplitType(expense.splitType),
      currency: expense.currency,
      participants: parts.map((p) => ({ userId: mapUser(p.userId), amount: cents(p.amount) })),
      currentUserId: mapUser(expense.addedBy),
      expenseDate: expense.expenseDate,
    };
    const insert = (splitType: SplitType) =>
      runBalanceTransaction((tx) => insertExpense(tx, groupId, { ...input, splitType }));
    try {
      let created;
      try {
        created = await insert(input.splitType);
      } catch (error) {
        // A shape the new app checks more strictly (e.g. an old group settlement): the same
        // amounts as an exact split give the same balances.
        if (SplitType.EXACT === input.splitType) {
          throw error;
        }
        created = await insert(SplitType.EXACT);
        fellBack.push(`${expense.name} (${expense.splitType})`);
      }
      await db.$executeRaw`UPDATE "Expense" SET "createdAt" = ${expense.createdAt}, "updatedAt" = ${expense.updatedAt} WHERE id = ${created.id}`;
      expenseMap.set(expense.id, created.id);
    } catch (error) {
      failed.push({
        id: expense.id,
        name: expense.name,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  log(`Expenses: ${expenseMap.size} of ${expenses.length} copied`);
  if (fellBack.length) {
    log(`  copied as exact splits instead: ${fellBack.join('; ')}`);
  }
  if (failed.length) {
    log(`  NOT copied (${failed.length}):`);
    failed.forEach((f) => log(`    ${f.id} "${f.name}": ${f.error}`));
  }

  // Comments
  const noteRows = notes
    .filter((n) => expenseMap.has(n.expenseId))
    .map((n) => ({
      expenseId: expenseMap.get(n.expenseId)!,
      note: n.note,
      createdById: mapUser(n.createdById),
      createdAt: n.createdAt,
    }));
  if (noteRows.length) {
    await db.expenseNote.createMany({ data: noteRows });
  }
  log(`Comments: ${noteRows.length}`);

  // Simplify debts, where the old group did
  const simplified = groups.filter((g) => g.simplifyDebts);
  for (const group of simplified) {
    await runBalanceTransaction((tx) => setGroupSimplifyDebts(tx, groupMap.get(group.id)!, true));
  }
  if (simplified.length) {
    log(`Simplify debts on: ${simplified.map((g) => g.name).join(', ')}`);
  }

  // Archive groups that were archived, and mark deleted accounts
  for (const group of groups.filter((g) => g.archivedAt)) {
    await db.group.update({
      where: { id: groupMap.get(group.id)! },
      data: { archivedAt: group.archivedAt },
    });
  }
  for (const user of usedUsers.filter((u) => u.deletedAt)) {
    await db.user.update({ where: { id: mapUser(user.id) }, data: { deletedAt: user.deletedAt } });
  }

  // Check: every balance matches what the old app shows. It shows a group's own balances, or,
  // with "Simplify debts", the fewest payments for the group; expenses outside groups as they are.
  const oldRows = await q<OldBalance & { groupId: number | null }>(
    `SELECT e."groupId", e."paidBy" AS "userId", ep."userId" AS "friendId", e.currency, SUM(-ep.amount) AS amount
       FROM "ExpenseParticipant" ep JOIN "Expense" e ON e.id = ep."expenseId"
      WHERE e."deletedAt" IS NULL AND ep."userId" <> e."paidBy"
      GROUP BY e."groupId", e."paidBy", ep."userId", e.currency`,
  );
  const simplifiedOld = new Set(groups.filter((g) => g.simplifyDebts).map((g) => g.id));
  const expected = new Map<string, number>();
  const add = (a: number, b: number, currency: string, amount: number) => {
    const key = `${a}:${b}:${currency}`;
    expected.set(key, (expected.get(key) ?? 0) + amount);
  };
  const nets = new Map<string, Map<number, number>>();
  for (const row of oldRows) {
    const payer = mapUser(row.userId);
    const debtor = mapUser(row.friendId);
    const amount = Number(row.amount);
    if (null !== row.groupId && simplifiedOld.has(row.groupId)) {
      const key = `${row.groupId}:${row.currency}`;
      const net = nets.get(key) ?? new Map<number, number>();
      net.set(payer, (net.get(payer) ?? 0) + amount);
      net.set(debtor, (net.get(debtor) ?? 0) - amount);
      nets.set(key, net);
      continue;
    }
    add(payer, debtor, row.currency, amount);
    add(debtor, payer, row.currency, -amount);
  }
  for (const [key, net] of nets) {
    const currency = key.slice(key.indexOf(':') + 1);
    for (const [creditor, debtor, amount] of simplifyNets(net)) {
      add(creditor, debtor, currency, amount);
      add(debtor, creditor, currency, -amount);
    }
  }
  const newBalances = await db.balance.findMany();
  const actual = new Map(
    newBalances.map((b) => [`${b.userId}:${b.friendId}:${b.currency}`, b.amount]),
  );
  const keys = new Set([...expected.keys(), ...actual.keys()]);
  const names = new Map(
    (await db.user.findMany({ where: { id: { in: [...userMap.values()] } } })).map((u) => [
      u.id,
      u.name ?? u.email ?? `user ${u.id}`,
    ]),
  );
  const mismatches = [...keys].filter((key) => (expected.get(key) ?? 0) !== (actual.get(key) ?? 0));
  const describe = (key: string, amount: number) => {
    const [a, b, currency] = key.split(':');
    const owed = names.get(Number(a));
    const owes = names.get(Number(b));
    return `${owes} owes ${owed} ${(amount / 100).toFixed(2)} ${currency}`;
  };
  if (mismatches.length) {
    log(`\nBALANCE CHECK: ${mismatches.length / 2} differences:`);
    mismatches
      .filter((key) => 0 < (expected.get(key) ?? 0) || 0 < (actual.get(key) ?? 0))
      .slice(0, 50)
      .forEach((key) => {
        log(
          `  old app: ${describe(key, expected.get(key) ?? 0)}; new app: ${describe(key, actual.get(key) ?? 0)}`,
        );
      });
  } else {
    log(`\nBalance check: every balance matches what the old app shows.`);
  }
  log('\nBalances now (compare with the old app):');
  [...actual]
    .filter(([, amount]) => 0 < amount)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([key, amount]) => log(`  ${describe(key, amount)}`));

  const future = expenses.filter((e) => e.expenseDate > new Date()).length;
  if (future) {
    log(
      `\nNote: ${future} expenses are dated in the future. The old app leaves them out of balances ` +
        'until their date; the new app counts them now.',
    );
  }

  await old.$disconnect();
};

main()
  .then(() => db.$disconnect())
  .catch(async (error) => {
    console.error(error instanceof Prisma.PrismaClientKnownRequestError ? error.message : error);
    await db.$disconnect();
    process.exit(1);
  });
