// Page: Popular Learning Goals — Rendering method: ISR. The list is the same for everybody, so it is generated on the server
// and regenerated in the background at most once every 2 minutes (`revalidate = 120`): fast like a static page, never stale for long.
import Link from 'next/link';
import { CATEGORIES_API, Category, GOALS_API, PopularGoal, getJson } from '@/lib/api';

export const revalidate = 120;

export default async function PopularGoals() {
  const [goals, categories] = await Promise.all([
    getJson<PopularGoal[]>(`${GOALS_API}/goals/popular?limit=12`, [], { next: { revalidate: 120 } }),
    getJson<Category[]>(`${CATEGORIES_API}/categories`, [], { next: { revalidate: 120 } }),
  ]);
  const catName = (id?: string) => categories.find((c) => c._id === id)?.name;

  return (
    <main className="container">
      <h1>Popular Learning Goals</h1>
      <p>The skills most SkillSwap members are learning right now. Pick one and create your own goal in the <Link href="/learning-dashboard">dashboard</Link>.</p>
      {goals.length === 0 && <div className="card"><p>No goals yet — be the first to <Link href="/learning-dashboard">create one</Link>.</p></div>}
      <div className="grid">
        {goals.map((g, i) => (
          <article className="card" key={g.skillTitle}>
            <h3>#{i + 1} {g.skillTitle}</h3>
            <span className="tag accepted">{g.learners} {g.learners === 1 ? 'learner' : 'learners'}</span>
            <span className="tag active">{g.activeGoals} active</span>
            <span className="tag completed">{g.completedGoals} completed</span>
            {catName(g.categoryId) && <span className="tag">{catName(g.categoryId)}</span>}
          </article>
        ))}
      </div>
      <p className="muted">Refreshed at most every 2 minutes.</p>
    </main>
  );
}
