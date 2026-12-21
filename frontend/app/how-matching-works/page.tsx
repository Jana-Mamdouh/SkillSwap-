// Rendering method: SSG — fixed explanation text, built once at build time.
import Link from 'next/link';

export const dynamic = 'force-static';

export default function HowMatchingWorks() {
  return (
    <main className="container">
      <h1>How Matching Works</h1>
      <p>SkillSwap is about exchanging skills, not money. Matching uses a few simple rules — no AI — so it is always easy to see why someone was suggested to you.</p>

      <h2>1. Tell us what you offer and what you want</h2>
      <p>In <Link href="/manage-my-skills">Manage My Skills</Link> add skills you can <strong>teach</strong> (offered) and skills you want to <strong>learn</strong> (wanted).</p>

      <h2>2. We match your wishes with what others offer</h2>
      <p>For every skill you want, we look for people who <strong>offer</strong> the same or a related skill. Each match gets a score from 0 to 100:</p>
      <table className="rule-table">
        <thead><tr><th>Rule</th><th>Points</th><th>Example</th></tr></thead>
        <tbody>
          <tr><td>Same skill</td><td>+60</td><td>You want “Python”, they offer “python”</td></tr>
          <tr><td>Similar skill (whole words)</td><td>+40</td><td>“Python” and “Python Basics”</td></tr>
          <tr><td>Same category only</td><td>+20</td><td>“Figma” and “Photoshop” (both Design)</td></tr>
          <tr><td>Level bonus</td><td>+10</td><td>They are at least as advanced as the level you want</td></tr>
          <tr><td>Mutual exchange</td><td>+30</td><td>They also want something that you offer</td></tr>
        </tbody>
      </table>
      <p className="muted">The best skill pair counts (max 70) and the mutual bonus is added on top, so the score never goes above 100.</p>

      <h2>Example</h2>
      <div className="card">
        <p>You want <strong>Figma</strong> (Beginner) and offer <strong>Python</strong>. Sara offers <strong>Figma</strong> (Advanced) and wants <strong>Python</strong>.</p>
        <p>Same skill (60) + level bonus (10) + mutual exchange (30) = <strong>100 / 100</strong> — a perfect match.</p>
      </div>

      <h2>3. Filter and choose</h2>
      <p>In <Link href="/my-matches">My Matches</Link> filter by category, level, minimum score or mutual exchanges only. The best matches are shown first.</p>

      <h2>4. Send an exchange request</h2>
      <p>Press <strong>Request</strong> next to a skill. Your partner sees it under <Link href="/exchange-requests">Exchange Requests</Link> and can <strong>accept</strong> or <strong>reject</strong> it. You can <strong>cancel</strong> a request while it is still pending.</p>

      <h2>5. Get the answer instantly</h2>
      <p>You do not need to refresh the page. SkillSwap keeps a connection open (HTTP long polling) and shows the answer the moment your partner responds.</p>

      <p><Link href="/recommended-skills">See which skills are popular right now →</Link></p>
    </main>
  );
}
