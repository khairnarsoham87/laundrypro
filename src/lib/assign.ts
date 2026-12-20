export type Candidate = { id: number; openTasks: number; samePincode: number; areaMatch: boolean; doneToday: number };

/**
 * The fairest person for a trip: a light load first, then someone who already goes to that area.
 * Ties go to the person who has done fewer trips today.
 */
export function pickStaff(list: Candidate[]): number | null {
  const score = (c: Candidate) => c.openTasks * 10 - Math.min(c.samePincode, 2) * 6 - (c.areaMatch ? 8 : 0);
  return [...list].sort((a, b) => score(a) - score(b) || a.doneToday - b.doneToday || a.id - b.id)[0]?.id ?? null;
}
