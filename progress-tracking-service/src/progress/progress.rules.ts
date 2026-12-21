/** Simple, explainable rules for the completion percentage (pure functions, unit-tested). */
export const SESSION_POINTS = 10; // every completed session = +10 %

/** completed milestones / total milestones, as a whole percent (0 when the goal has no milestones). */
export function milestonePercent(completedIds: string[], milestoneIds: string[]): number {
  if (milestoneIds.length === 0) return 0;
  const done = completedIds.filter((id) => milestoneIds.includes(id)).length;
  return Math.round((done / milestoneIds.length) * 100);
}

/** each completed session adds SESSION_POINTS %, capped at 100. */
export function sessionPercent(sessions: number): number {
  return Math.min(100, sessions * SESSION_POINTS);
}

/** The percentage never goes DOWN because of a new milestone / session, only up. */
export function raise(current: number, ...candidates: number[]): number {
  return Math.min(100, Math.max(current, ...candidates));
}
