-- Daily article views by source. The rollup deletes raw events, which are the
-- only other place a view's source is stored.
CREATE TABLE "ArticleSourceStat" (
    "id" TEXT NOT NULL,
    "articleId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ArticleSourceStat_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ArticleSourceStat_articleId_date_source_key" ON "ArticleSourceStat"("articleId", "date", "source");
CREATE INDEX "ArticleSourceStat_date_idx" ON "ArticleSourceStat"("date");

ALTER TABLE "ArticleSourceStat" ADD CONSTRAINT "ArticleSourceStat_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Server-only table: with no policies, Supabase's public API cannot read it.
ALTER TABLE "ArticleSourceStat" ENABLE ROW LEVEL SECURITY;
