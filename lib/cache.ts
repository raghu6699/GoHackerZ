import { unstable_cache } from "next/cache";

/**
 * Share a read across requests for a few seconds, so a crowd on one page costs
 * one query. Only for plain JSON results (Dates come back as strings) and never
 * for anything that differs per user.
 */
export function cached<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  key: string,
  seconds: number
): (...args: A) => Promise<R> {
  const shared = unstable_cache(fn, [key], { revalidate: seconds, tags: [key] });
  return async (...args: A) => {
    try {
      return await shared(...args);
    } catch (e) {
      // Scripts and tests run outside Next, where there is no cache to use.
      if (/incrementalCache|static generation store/i.test(String(e))) return fn(...args);
      throw e;
    }
  };
}
