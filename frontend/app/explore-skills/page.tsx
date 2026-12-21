// Rendering method: ISR — the page shell + first list are generated on the server and
// regenerated at most once every 60 seconds. Live updates are added by client short polling.
import ExplorePolling from '@/components/ExplorePolling';
import { CATEGORIES_API, Category, Skill, SKILLS_API, getJson } from '@/lib/api';

export const revalidate = 60;

export default async function ExploreSkills() {
  const [skills, categories] = await Promise.all([
    getJson<Skill[]>(`${SKILLS_API}/skills?limit=100`, [], { next: { revalidate: 60 } }),
    getJson<Category[]>(`${CATEGORIES_API}/categories`, [], { next: { revalidate: 60 } }),
  ]);
  return (
    <main className="container">
      <h1>Explore Skills</h1>
      <p>Find a skill to learn or someone to teach you.</p>
      <ExplorePolling initialSkills={skills} categories={categories} />
    </main>
  );
}
