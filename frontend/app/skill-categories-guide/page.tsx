// Rendering method: SSG — static informational content, built once at build time.
export const dynamic = 'force-static';

const categories: [string, string][] = [
  ['Programming', 'Python, JavaScript, Java, C++'],
  ['Design', 'Figma, UI/UX, Photoshop'],
  ['Marketing', 'SEO, Social Media, Content Marketing'],
  ['Photography', 'Portrait, Product, Photo Editing'],
  ['Languages', 'English, French, Spanish'],
];

export default function CategoriesGuide() {
  return (
    <main className="container">
      <h1>Skill Categories Guide</h1>
      <p>Explore areas where members can exchange knowledge.</p>
      <div className="grid">
        {categories.map(([name, examples]) => (
          <article className="card" key={name}><h2>{name}</h2><p>{examples}</p></article>
        ))}
      </div>
    </main>
  );
}
