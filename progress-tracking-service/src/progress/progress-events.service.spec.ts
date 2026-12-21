import { ProgressEvents } from './progress-events.service';

const event = (goalId: string) => ({ type: 'percentage_updated' as const, goalId, progress: null, stats: {}, at: 'now' });

describe('ProgressEvents (SSE pub/sub)', () => {
  it('delivers an event only to the stream of that user', () => {
    const events = new ProgressEvents();
    const alice: any[] = []; const bob: any[] = [];
    const a = events.stream('alice').subscribe((e) => alice.push(e));
    const b = events.stream('bob').subscribe((e) => bob.push(e));
    events.publish('alice', event('g1'));
    expect(alice).toHaveLength(1);
    expect(bob).toHaveLength(0);
    a.unsubscribe(); b.unsubscribe();
  });
  it('removes the listener when the client disconnects (no leak)', () => {
    const events = new ProgressEvents();
    const sub = events.stream('alice').subscribe();
    expect(events.listenerCount('alice')).toBe(1);
    sub.unsubscribe();
    expect(events.listenerCount('alice')).toBe(0);
  });
  it('several open tabs of the same user all receive the event', () => {
    const events = new ProgressEvents();
    const got: string[] = [];
    events.stream('alice').subscribe(() => got.push('tab1'));
    events.stream('alice').subscribe(() => got.push('tab2'));
    events.publish('alice', event('g1'));
    expect(got).toEqual(['tab1', 'tab2']);
  });
});
