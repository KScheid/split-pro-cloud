-- TheBox fork: payment handles, and who added a friend that has no email.
-- Additive only: a new table beside "User".
CREATE TABLE "TheBoxUserExtra" (
    "userId" INTEGER NOT NULL,
    "venmoUsername" TEXT,
    "paypalUsername" TEXT,
    "zelleContact" TEXT,
    "addedById" INTEGER,

    CONSTRAINT "TheBoxUserExtra_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "TheBoxUserExtra" ADD CONSTRAINT "TheBoxUserExtra_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
