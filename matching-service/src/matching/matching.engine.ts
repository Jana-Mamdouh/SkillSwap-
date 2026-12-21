/**
 * Matching engine — SIMPLE RULES, no AI.
 *
 * For a user ("me") we look for other users who OFFER a skill that I WANT.
 * Each (my wanted skill, their offered skill) pair gets a score:
 *
 *   same skill title ............. 60   ("Python" vs "python")
 *   similar title (whole words) .. 40   ("Python" vs "Python Basics")
 *   same category only ........... 20
 *   + level bonus ................ 10   (their level >= the level I want)
 *
 * The user score = best direct pair (max 70) + 30 if the exchange is MUTUAL
 * (they also want something that I offer)  ->  capped at 100.
 */
export type Level = 'Beginner' | 'Intermediate' | 'Advanced';
export type SkillType = 'offered' | 'wanted';

export interface SkillLite {
  _id: string;
  title: string;
  categoryId: string;
  ownerId: string;
  level: Level;
  type: SkillType;
}

export interface SkillRef {
  _id: string;
  title: string;
  level: Level;
  categoryId: string;
}

export type PairReason = 'same_skill' | 'similar_skill' | 'same_category';

export interface PairMatch {
  wantedSkill: SkillRef;
  offeredSkill: SkillRef;
  score: number;
  reason: PairReason;
}

export interface UserMatch {
  partnerId: string;
  score: number;
  isMutual: boolean;
  /** Their offered skills that match something I want (these can be requested). */
  theyOffer: PairMatch[];
  /** My offered skills that match something they want (what I can give back). */
  iOffer: PairMatch[];
}

export interface MatchFilters {
  minScore?: number;
  categoryId?: string;
  level?: Level;
  mutualOnly?: boolean;
  q?: string;
  limit?: number;
}

export const SCORING = {
  SAME_TITLE: 60,
  SIMILAR_TITLE: 40,
  SAME_CATEGORY: 20,
  LEVEL_BONUS: 10,
  MUTUAL_BONUS: 30,
  MAX: 100,
} as const;

const LEVEL_RANK: Record<Level, number> = { Beginner: 1, Intermediate: 2, Advanced: 3 };

/** lower-case, strip accents / punctuation, collapse spaces ("C++" -> "c", "Node.js" -> "node js"). */
export const normalizeTitle = (title: string): string =>
  (title || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const tokens = (normalized: string) => normalized.split(' ').filter(Boolean);

/** true when every word of the shorter title is a whole word of the longer one ("python" ⊂ "python basics"). */
function isSimilarTitle(a: string, b: string): boolean {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return false;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (short.join('').length < 3) return false; // too short to be meaningful
  return short.every((w) => long.includes(w));
}

const toRef = (s: SkillLite): SkillRef => ({ _id: String(s._id), title: s.title, level: s.level, categoryId: s.categoryId });

/** Score of one wanted/offered pair. `score` is 0 when the two skills are unrelated. */
export function scorePair(wanted: SkillLite, offered: SkillLite): PairMatch | null {
  const nw = normalizeTitle(wanted.title);
  const no = normalizeTitle(offered.title);
  let base = 0;
  let reason: PairReason = 'same_category';
  if (nw && nw === no) { base = SCORING.SAME_TITLE; reason = 'same_skill'; }
  else if (isSimilarTitle(nw, no)) { base = SCORING.SIMILAR_TITLE; reason = 'similar_skill'; }
  else if (wanted.categoryId && wanted.categoryId === offered.categoryId) { base = SCORING.SAME_CATEGORY; reason = 'same_category'; }
  if (base === 0) return null;
  const bonus = LEVEL_RANK[offered.level] >= LEVEL_RANK[wanted.level] ? SCORING.LEVEL_BONUS : 0;
  return { wantedSkill: toRef(wanted), offeredSkill: toRef(offered), score: base + bonus, reason };
}

/** For every skill in `offered` keep only its best match among `wanted`. Sorted by score (high -> low). */
function bestPairsPerOffered(wanted: SkillLite[], offered: SkillLite[]): PairMatch[] {
  const result: PairMatch[] = [];
  for (const o of offered) {
    let best: PairMatch | null = null;
    for (const w of wanted) {
      const p = scorePair(w, o);
      if (p && (!best || p.score > best.score)) best = p;
    }
    if (best) result.push(best);
  }
  return result.sort((x, y) => y.score - x.score);
}

export const userScore = (theyOffer: PairMatch[], isMutual: boolean): number =>
  Math.min(SCORING.MAX, (theyOffer[0]?.score ?? 0) + (isMutual ? SCORING.MUTUAL_BONUS : 0));

/**
 * Finds every user that offers something I want.
 * `skills` = all skills (offered + wanted, all owners). Result sorted: score desc, mutual first, more pairs first.
 */
export function computeMatches(userId: string, skills: SkillLite[]): UserMatch[] {
  const mine = skills.filter((s) => s.ownerId === userId);
  const myWanted = mine.filter((s) => s.type === 'wanted');
  const myOffered = mine.filter((s) => s.type === 'offered');
  if (!myWanted.length) return []; // nothing to learn -> nothing to match

  const byOwner = new Map<string, SkillLite[]>();
  for (const s of skills) {
    if (s.ownerId === userId) continue;
    (byOwner.get(s.ownerId) ?? byOwner.set(s.ownerId, []).get(s.ownerId)!).push(s);
  }

  const matches: UserMatch[] = [];
  for (const [partnerId, theirs] of byOwner) {
    const theyOffer = bestPairsPerOffered(myWanted, theirs.filter((s) => s.type === 'offered'));
    if (!theyOffer.length) continue;
    // reverse direction: what I can give back (their wanted skills vs my offered skills)
    const iOffer = bestPairsPerOffered(theirs.filter((s) => s.type === 'wanted'), myOffered);
    const isMutual = iOffer.length > 0;
    matches.push({ partnerId, score: userScore(theyOffer, isMutual), isMutual, theyOffer, iOffer });
  }
  return matches.sort((a, b) => b.score - a.score || Number(b.isMutual) - Number(a.isMutual) || b.theyOffer.length - a.theyOffer.length);
}

/** Applies the user's filters. Pair-level filters (category / level / q) re-score the match. */
export function applyFilters(matches: UserMatch[], f: MatchFilters = {}): UserMatch[] {
  const q = f.q ? normalizeTitle(f.q) : '';
  const result: UserMatch[] = [];
  for (const m of matches) {
    let theyOffer = m.theyOffer;
    if (f.categoryId) theyOffer = theyOffer.filter((p) => p.offeredSkill.categoryId === f.categoryId);
    if (f.level) theyOffer = theyOffer.filter((p) => p.offeredSkill.level === f.level);
    if (q) {
      const partnerHit = normalizeTitle(m.partnerId).includes(q);
      theyOffer = theyOffer.filter((p) => partnerHit || normalizeTitle(p.offeredSkill.title).includes(q) || normalizeTitle(p.wantedSkill.title).includes(q));
    }
    if (!theyOffer.length) continue;
    if (f.mutualOnly && !m.isMutual) continue;
    const score = theyOffer === m.theyOffer ? m.score : userScore(theyOffer, m.isMutual);
    if (f.minScore !== undefined && score < f.minScore) continue;
    result.push({ ...m, theyOffer, score });
  }
  result.sort((a, b) => b.score - a.score || Number(b.isMutual) - Number(a.isMutual));
  return f.limit ? result.slice(0, f.limit) : result;
}

export interface RecommendedSkill {
  title: string;
  categoryId: string;
  offeredBy: number; // distinct users offering it
  wantedBy: number; // distinct users who want it
}

/**
 * Public "Recommended skills to exchange": groups every skill by its normalised title.
 *  - readyToExchange: someone offers it AND someone wants it  -> an exchange can start right now
 *  - needTeachers:    people want it but nobody offers it yet -> a chance to become the first teacher
 */
export function computeRecommendations(skills: SkillLite[], limit = 8) {
  const groups = new Map<string, { title: string; categoryId: string; offered: Set<string>; wanted: Set<string> }>();
  for (const s of skills) {
    const key = normalizeTitle(s.title);
    if (!key) continue;
    const g = groups.get(key) ?? { title: s.title.trim(), categoryId: s.categoryId, offered: new Set<string>(), wanted: new Set<string>() };
    (s.type === 'offered' ? g.offered : g.wanted).add(s.ownerId);
    groups.set(key, g);
  }
  const all: RecommendedSkill[] = [...groups.values()].map((g) => ({ title: g.title, categoryId: g.categoryId, offeredBy: g.offered.size, wantedBy: g.wanted.size }));
  const readyToExchange = all
    .filter((g) => g.offeredBy > 0 && g.wantedBy > 0)
    .sort((a, b) => Math.min(b.offeredBy, b.wantedBy) - Math.min(a.offeredBy, a.wantedBy) || b.offeredBy + b.wantedBy - (a.offeredBy + a.wantedBy))
    .slice(0, limit);
  const needTeachers = all
    .filter((g) => g.offeredBy === 0 && g.wantedBy > 0)
    .sort((a, b) => b.wantedBy - a.wantedBy)
    .slice(0, limit);
  return { readyToExchange, needTeachers };
}
