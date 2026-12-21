// Rendering method: SSR — rendered on every request so the details are always the latest.
import Link from 'next/link';
import { CATEGORIES_API, Category, SKILLS_API, Skill, getJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

type ReviewSummary = { averageRating: number; totalReviews: number };

export default async function SkillDetails({ params }: { params: { id: string } }) {
  const skill = await getJson<Skill | null>(`${SKILLS_API}/skills/${params.id}`, null, { cache: 'no-store' });
  if (!skill) return <main className="container"><h1>Skill not found</h1><Link href="/explore-skills">← Back to Explore</Link></main>;

  const [category, reviews] = await Promise.all([
    getJson<Category | null>(`${CATEGORIES_API}/categories/${skill.categoryId}`, null, { cache: 'no-store' }),
    // Integration with Person 6 (Reviews Service): rating of the skill owner. Contract is documented in README.
    getJson<ReviewSummary | null>(`${SKILLS_API}/skills/${skill._id}/owner-rating`, null, { cache: 'no-store' }),
  ]);

  return (
    <main className="container">
      <Link href="/explore-skills">← Back to Explore</Link>
      <article className="card">
        <h1>{skill.title}</h1>
        <p>{skill.description}</p>
        <span className="tag">{skill.level}</span><span className="tag">{skill.type}</span>
        <span className="tag">{category?.name ?? 'Unknown category'}</span>
        <p>Skill owner: <strong>{skill.ownerId}</strong></p>
        <p>
          Owner rating:{' '}
          {reviews ? <strong>⭐ {reviews.averageRating.toFixed(1)} ({reviews.totalReviews} reviews)</strong>
            : <span className="muted">not available yet</span>}
        </p>
        <p className="muted">Created: {new Date(skill.createdAt).toLocaleString()}</p>
      </article>
    </main>
  );
}
