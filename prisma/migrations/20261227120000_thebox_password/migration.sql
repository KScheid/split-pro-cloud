-- TheBox fork: optional password sign-in. Additive only: a new table beside "User".
CREATE TABLE "TheBoxPassword" (
    "userId" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TheBoxPassword_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "TheBoxPassword" ADD CONSTRAINT "TheBoxPassword_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
