import { applyFilters, computeMatches, computeRecommendations, normalizeTitle, scorePair, SkillLite } from './matching.engine';

let n = 0;
const skill = (ownerId: string, type: 'offered' | 'wanted', title: string, level: SkillLite['level'] = 'Intermediate', categoryId = 'cat-prog'): SkillLite =>
  ({ _id: `s${++n}`, ownerId, type, title, level, categoryId });

describe('matching engine (simple rules)', () => {
  it('normalizeTitle ignores case, accents and punctuation', () => {
    expect(normalizeTitle('  Node.JS ')).toBe('node js');
    expect(normalizeTitle('Café')).toBe('cafe');
  });

  describe('scorePair', () => {
    it('same title = 60 (+10 when the teacher level is high enough)', () => {
      expect(scorePair(skill('a', 'wanted', 'Python', 'Beginner'), skill('b', 'offered', 'python', 'Advanced'))).toMatchObject({ score: 70, reason: 'same_skill' });
      expect(scorePair(skill('a', 'wanted', 'Python', 'Advanced'), skill('b', 'offered', 'Python', 'Beginner'))).toMatchObject({ score: 60, reason: 'same_skill' });
    });
    it('similar title (whole words) = 40', () => {
      expect(scorePair(skill('a', 'wanted', 'Python'), skill('b', 'offered', 'Python Basics'))).toMatchObject({ score: 50, reason: 'similar_skill' });
    });
    it('"Java" is NOT similar to "JavaScript" -> falls back to the category rule (20)', () => {
      expect(scorePair(skill('a', 'wanted', 'Java'), skill('b', 'offered', 'JavaScript'))).toMatchObject({ score: 30, reason: 'same_category' });
    });
    it('same category only = 20, different category = no match', () => {
      expect(scorePair(skill('a', 'wanted', 'Go'), skill('b', 'offered', 'Rust'))?.reason).toBe('same_category');
      expect(scorePair(skill('a', 'wanted', 'Go', 'Beginner', 'c1'), skill('b', 'offered', 'Figma', 'Beginner', 'c2'))).toBeNull();
    });
  });

  describe('computeMatches', () => {
    const skills = [
      skill('me', 'wanted', 'Figma', 'Beginner', 'cat-design'),
      skill('me', 'offered', 'Python', 'Advanced'),
      // bob: offers Figma and wants Python  -> mutual
      skill('bob', 'offered', 'Figma', 'Advanced', 'cat-design'),
      skill('bob', 'wanted', 'Python', 'Beginner'),
      // carol: offers Figma but wants nothing I offer -> one-way
      skill('carol', 'offered', 'Figma', 'Beginner', 'cat-design'),
      // dave: offers something unrelated
      skill('dave', 'offered', 'Cooking', 'Advanced', 'cat-food'),
    ];
    const result = computeMatches('me', skills);

    it('finds only users that offer something I want', () => {
      expect(result.map((m) => m.partnerId)).toEqual(['bob', 'carol']);
    });
    it('mutual exchange gets +30 and ranks first', () => {
      expect(result[0]).toMatchObject({ partnerId: 'bob', isMutual: true, score: 100 });
      expect(result[1]).toMatchObject({ partnerId: 'carol', isMutual: false, score: 70 });
    });
    it('lists what they offer and what I can give back', () => {
      expect(result[0].theyOffer[0].offeredSkill.title).toBe('Figma');
      expect(result[0].iOffer[0].offeredSkill.title).toBe('Python');
    });
    it('never matches me with myself and returns [] when I want nothing', () => {
      expect(result.find((m) => m.partnerId === 'me')).toBeUndefined();
      expect(computeMatches('bob', [skill('bob', 'offered', 'X'), skill('al', 'offered', 'X')])).toEqual([]);
    });
    it('score is capped at 100', () => {
      expect(Math.max(...result.map((m) => m.score))).toBeLessThanOrEqual(100);
    });

    describe('applyFilters', () => {
      it('minScore / mutualOnly / limit', () => {
        expect(applyFilters(result, { minScore: 80 }).map((m) => m.partnerId)).toEqual(['bob']);
        expect(applyFilters(result, { mutualOnly: true }).map((m) => m.partnerId)).toEqual(['bob']);
        expect(applyFilters(result, { limit: 1 })).toHaveLength(1);
      });
      it('level filter applies to the skill they offer and re-scores', () => {
        const r = applyFilters(result, { level: 'Beginner' });
        expect(r.map((m) => m.partnerId)).toEqual(['carol']);
      });
      it('category + text filters', () => {
        expect(applyFilters(result, { categoryId: 'cat-design' })).toHaveLength(2);
        expect(applyFilters(result, { categoryId: 'cat-food' })).toHaveLength(0);
        expect(applyFilters(result, { q: 'FIG' })).toHaveLength(2);
        expect(applyFilters(result, { q: 'bob' }).map((m) => m.partnerId)).toEqual(['bob']);
      });
    });
  });

  it('computeRecommendations splits ready-to-exchange and need-teachers', () => {
    const rec = computeRecommendations([
      skill('a', 'offered', 'Python'), skill('b', 'wanted', 'python'), skill('c', 'wanted', 'Python'),
      skill('d', 'wanted', 'Rust'), skill('e', 'wanted', 'Rust'),
      skill('f', 'offered', 'Cooking'),
    ]);
    expect(rec.readyToExchange.map((r) => [r.title, r.offeredBy, r.wantedBy])).toEqual([['Python', 1, 2]]);
    expect(rec.needTeachers.map((r) => [r.title, r.wantedBy])).toEqual([['Rust', 2]]);
  });
});
