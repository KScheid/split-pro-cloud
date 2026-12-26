-- TheBox fork: per-group "Simplify debts"
ALTER TABLE "Group" ADD COLUMN "simplifyDebts" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "GroupBalance" ADD COLUMN "simplifyAdjustment" INTEGER NOT NULL DEFAULT 0;
