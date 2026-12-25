/**
 * With only an OpenRouter key, a free model does the reading. It is trusted to
 * flag posts for an editor, never to reject or delete them. A Claude key wins.
 */
export function isFlagOnly(): boolean {
  return !process.env.ANTHROPIC_API_KEY && Boolean(process.env.OPENROUTER_API_KEY);
}
