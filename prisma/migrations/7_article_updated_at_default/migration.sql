-- Article.updatedAt is now set by the app rather than stamped on every change.
ALTER TABLE "Article" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
