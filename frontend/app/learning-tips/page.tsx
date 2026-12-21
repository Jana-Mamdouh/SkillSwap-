// Page: Learning Tips — Rendering method: SSG. Fixed educational content that never changes per user,
// so it is generated ONCE at build time and served as a static file.
import Link from 'next/link';

export const dynamic = 'force-static';

const tips: { title: string; text: string; icon: string }[] = [
  { icon: '🎯', title: 'Set a specific goal', text: '“Learn Python” is vague. “Build a script that renames my files by the end of January” tells you when you are done.' },
  { icon: '🏁', title: 'Break it into milestones', text: 'Three to six small steps are easier to finish than one huge goal — and every ticked milestone moves your progress bar.' },
  { icon: '⏱️', title: 'Little and often', text: '30 focused minutes a day beat a 5-hour weekend. Record each study session so you can see your streak grow.' },
  { icon: '🤝', title: 'Learn with a partner', text: 'Book a session with someone who offers the skill. Teaching what you just learned is the fastest way to remember it.' },
  { icon: '🔁', title: 'Review what you learned', text: 'Write one sentence after every session (“Record progress”). Reading your history after a week is a free revision.' },
  { icon: '📅', title: 'Set a target date', text: 'A date creates a gentle deadline. If you fall behind, move it — do not drop the goal.' },
  { icon: '🛠️', title: 'Build something real', text: 'Finish each milestone with a tiny project. Using a skill beats reading about it.' },
  { icon: '🎉', title: 'Celebrate progress', text: 'When a goal reaches 100% it moves to “completed”. Then pick the next skill from the popular goals.' },
];

export default function LearningTips() {
  return (
    <main className="container">
      <h1>Learning Tips</h1>
      <p>Simple habits that help you finish what you start on SkillSwap.</p>
      <div className="grid">
        {tips.map((t) => <article className="card" key={t.title}><h3>{t.icon} {t.title}</h3><p>{t.text}</p></article>)}
      </div>
      <p><Link href="/learning-dashboard">Start tracking your goals →</Link> · <Link href="/popular-goals">See popular goals</Link></p>
    </main>
  );
}
