-- Verdicts from the moderation agent (lib/moderation.ts). Kept apart from
-- "Article" so article pages never depend on this table.

CREATE TABLE "ArticleModeration" (
    "articleId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "verdict" TEXT NOT NULL,
    "aiLikelihood" INTEGER NOT NULL,
    "relevance" TEXT NOT NULL,
    "promotional" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "restoredAt" TIMESTAMP(3),

    CONSTRAINT "ArticleModeration_pkey" PRIMARY KEY ("articleId")
);

ALTER TABLE "ArticleModeration" ADD CONSTRAINT "ArticleModeration_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Server-only table: with no policies, Supabase's public API cannot read it.
ALTER TABLE "ArticleModeration" ENABLE ROW LEVEL SECURITY;
