import { prisma } from "@/lib/prisma";

/** Permanently delete an article. The database refuses while any of these still point at it. */
export async function deleteArticleCompletely(articleId: string): Promise<void> {
  await prisma.$transaction([
    prisma.commentLike.deleteMany({ where: { comment: { articleId } } }),
    prisma.comment.deleteMany({ where: { articleId } }),
    prisma.reaction.deleteMany({ where: { articleId } }),
    prisma.bookmark.deleteMany({ where: { articleId } }),
    prisma.reviewComment.deleteMany({ where: { articleId } }),
    prisma.article.delete({ where: { id: articleId } }),
  ]);
}
