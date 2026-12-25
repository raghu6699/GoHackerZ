import { cached } from "./cache";
import { isDbAvailable } from "./prisma";
import { getAllSubmissions } from "./hackathons";
import { getSubmissionPage, SUBMISSION_PAGE_SIZE } from "./scale-queries";

/** One page of the showcase, shared by everyone looking at it for 30 seconds. */
export const getShowcasePage = cached(
  async (slug: string, hackathonId: string, page: number) => {
    if (isDbAvailable()) {
      try {
        const { submissions, total } = await getSubmissionPage(slug, page);
        return { submissions, total, pageSize: SUBMISSION_PAGE_SIZE };
      } catch (e) {
        console.warn("[getShowcasePage] DB query error:", e);
      }
    }
    const all = await getAllSubmissions(hackathonId);
    const start = (page - 1) * SUBMISSION_PAGE_SIZE;
    return { submissions: all.slice(start, start + SUBMISSION_PAGE_SIZE), total: all.length, pageSize: SUBMISSION_PAGE_SIZE };
  },
  "hackathon-showcase",
  30
);
