/** Editors, admins and trusted writers publish instantly; everyone else is reviewed first. */
export function canPublishWithoutReview(user: { role: string; trustLevel: number }): boolean {
  return user.role === "EDITOR" || user.role === "ADMIN" || user.trustLevel >= 3;
}
