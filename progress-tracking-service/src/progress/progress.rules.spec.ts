import { milestonePercent, raise, sessionPercent } from './progress.rules';

describe('progress rules', () => {
  it('milestonePercent = completed / total (only ids that still exist count)', () => {
    expect(milestonePercent([], ['a', 'b'])).toBe(0);
    expect(milestonePercent(['a'], ['a', 'b', 'c'])).toBe(33);
    expect(milestonePercent(['a', 'b'], ['a', 'b'])).toBe(100);
    expect(milestonePercent(['deleted'], ['a', 'b'])).toBe(0);
  });
  it('a goal without milestones has 0 % from milestones', () => expect(milestonePercent(['a'], [])).toBe(0));
  it('every completed session = +10 %, capped at 100', () => {
    expect(sessionPercent(0)).toBe(0);
    expect(sessionPercent(3)).toBe(30);
    expect(sessionPercent(25)).toBe(100);
  });
  it('raise never lowers the percentage and never exceeds 100', () => {
    expect(raise(60, 30)).toBe(60);
    expect(raise(20, 50, 30)).toBe(50);
    expect(raise(95, 120)).toBe(100);
  });
});
