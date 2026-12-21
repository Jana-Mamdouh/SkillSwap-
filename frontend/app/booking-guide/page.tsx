// Page: Session Booking Guide — Rendering method: SSG. The text never changes, so Next.js builds it once at build time
// (`force-static`) and serves it as a plain HTML file: the fastest option, no server work per visit.
import Link from 'next/link';

export const dynamic = 'force-static';

export default function BookingGuide() {
  return (
    <main className="container">
      <h1>Session Booking Guide</h1>
      <p>How to book, change and finish a skill-exchange session on SkillSwap.</p>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Book a session in 4 steps</h2>
        <ol className="steps">
          <li><strong>Agree on the exchange.</strong> Send an exchange request and wait until the other member accepts it (see <Link href="/exchange-requests">Exchange Requests</Link>). Linking a session to an accepted request is optional.</li>
          <li><strong>Choose a free time slot.</strong> Open <Link href="/book-session">Book a Session</Link> and look at the free slots of the other member.</li>
          <li><strong>Press Book.</strong> The slot becomes <em>reserved</em> for you immediately, so nobody else can take it.</li>
          <li><strong>Meet and learn.</strong> After the session, either of you presses <em>Mark completed</em>. Completed sessions count toward your <Link href="/learning-dashboard">learning progress</Link>.</li>
        </ol>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Offering your own time</h2>
        <ul>
          <li>Add time slots in <Link href="/book-session">Book a Session</Link> → “My availability”. A slot must start in the future and last between 15 minutes and 8 hours.</li>
          <li>Two of your slots cannot overlap.</li>
          <li>You can edit or delete a slot while it is <strong>available</strong>. A booked slot is <strong>reserved</strong> and locked until the booking is cancelled.</li>
          <li>“Mark reserved” blocks a slot by hand (for example when you become busy). “Make available” opens it again.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Rules</h2>
        <table className="rule-table">
          <thead><tr><th>You want to…</th><th>Who can do it</th><th>What happens</th></tr></thead>
          <tbody>
            <tr><td>Book a slot</td><td>Anyone except the slot owner</td><td>The slot is reserved automatically</td></tr>
            <tr><td>Reschedule</td><td>The person who booked</td><td>Moves to another free slot of the same teacher; the old slot is freed</td></tr>
            <tr><td>Cancel</td><td>Learner or teacher</td><td>The slot becomes available again</td></tr>
            <tr><td>Mark completed</td><td>Learner or teacher</td><td>The session is finished and counts toward progress</td></tr>
          </tbody>
        </table>
        <p className="muted">You cannot book two sessions at the same time, and you cannot book your own slot.</p>
      </section>

      <p>Looking for something to book? See the <Link href="/featured-sessions">Featured Learning Sessions</Link>.</p>
    </main>
  );
}
