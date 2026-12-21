// Rendering method: ISR — the page is generated on the server and regenerated at most every 2 minutes.
// The recommendations are general (same for everybody), so they can be cached and refreshed periodically.
import Link from 'next/link';
import { CATEGORIES_API, Category, MATCHING_API, Recommendations, RecommendedSkill, getJson } from '@/lib/api';

export const revalidate = 120;

export default async function RecommendedSkills() {
  const [rec, categories] = await Promise.all([
    getJson<Recommendations>(`${MATCHING_API}/matches/recommended?limit=8`, { readyToExchange: [], needTeachers: [] }, { next: { revalidate: 120 } }),
    getJson<Category[]>(`${CATEGORIES_API}/categories`, [], { next: { revalidate: 120 } }),
  ]);
  const catName = (id: string) => categories.find((c) => c._id === id)?.name ?? 'Unknown';
  const Card = ({ s }: { s: RecommendedSkill }) => (
    <article className="card">
      <h3>{s.title}</h3>
      <span className="tag">{catName(s.categoryId)}</span>
      <span className="tag accepted">{s.offeredBy} can teach</span>
      <span className="tag pending">{s.wantedBy} want to learn</span>
    </article>
  );

  return (
    <main className="container">
      <h1>Recommended Skills to Exchange</h1>
      <p>Skills that are popular right now. Add them to your profile in <Link href="/manage-my-skills">Manage My Skills</Link> to get matched.</p>

      <h2>Ready to exchange</h2>
      <p className="muted">Somebody teaches it and somebody wants to learn it.</p>
      {rec.readyToExchange.length === 0 && <p>No recommendations yet.</p>}
      <div className="grid">{rec.readyToExchange.map((s) => <Card key={s.title} s={s} />)}</div>

      <h2>Teachers needed</h2>
      <p className="muted">People want to learn these, but nobody offers them yet — be the first!</p>
      {rec.needTeachers.length === 0 && <p>Nothing here right now.</p>}
      <div className="grid">{rec.needTeachers.map((s) => <Card key={s.title} s={s} />)}</div>

      <p className="muted">This page is refreshed automatically every 2 minutes. Generated at {new Date().toLocaleTimeString()}.</p>
    </main>
  );
}
