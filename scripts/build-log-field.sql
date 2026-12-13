-- Bolo & Build: add a dedicated build log link to each submission.
-- Safe to run more than once. Run this BEFORE deploying the code that reads/writes the column.
ALTER TABLE "HackathonSubmission" ADD COLUMN IF NOT EXISTS "buildLogUrl" TEXT;
