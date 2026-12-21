// Rendering method: SSG — fixed guidance text, built once at build time.
import Link from 'next/link';

export const dynamic = 'force-static';

export default function CommunicationGuidelines() {
  return (
    <main className="container">
      <h1>Communication Guidelines</h1>
      <p>SkillSwap works because people trust each other. These simple rules keep every conversation friendly, safe and useful.</p>

      <h2>1. Be respectful</h2>
      <ul>
        <li>Be kind and patient — your partner is learning, just like you.</li>
        <li>No insults, harassment, hate speech or discrimination of any kind.</li>
        <li>Respect “no”. If someone does not want to continue an exchange, accept it.</li>
      </ul>

      <h2>2. Keep it about the exchange</h2>
      <ul>
        <li>Use the chat to agree on what you will teach each other, when, and how.</li>
        <li>Book the actual session from <strong>Book a Session</strong> so both of you get the same time slot.</li>
        <li>No advertising, spam or selling — SkillSwap is about exchanging skills, not money.</li>
      </ul>

      <h2>3. Protect your privacy</h2>
      <ul>
        <li>Do not share passwords, bank details or ID documents. SkillSwap will never ask for them in a chat.</li>
        <li>Think twice before sharing your phone number or home address.</li>
        <li>Public community discussions can be read by <strong>everyone</strong> — never post private information there.</li>
      </ul>

      <h2>4. Answer in reasonable time</h2>
      <p>Try to reply within a day. If you are busy, a short “I will answer tomorrow” helps your partner plan.</p>

      <h2>How the chat works</h2>
      <table className="rule-table">
        <thead><tr><th>Feature</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td>Start a conversation</td><td>After an exchange request is <strong>accepted</strong>, press “Start conversation” in <Link href="/exchange-requests">Exchange Requests</Link> or <Link href="/conversations">My Conversations</Link>.</td></tr>
          <tr><td>Live messages</td><td>Messages appear instantly for both people — no need to refresh (WebSockets).</td></tr>
          <tr><td>Seen / typing</td><td>“✓✓ Seen” means your partner opened the message; “… is typing” shows they are writing.</td></tr>
          <tr><td>Unread counter</td><td>The red number in the menu shows how many messages you have not read yet.</td></tr>
          <tr><td>Delete a message</td><td>You can delete your own messages. They stay as “This message was deleted”.</td></tr>
          <tr><td>Archive</td><td>Hides a conversation <strong>only for you</strong>. Find it again under “Archived”.</td></tr>
          <tr><td>Group discussions</td><td>The creator can add and remove people; anyone can leave. Public ones are listed in <Link href="/community-discussions">Community Discussions</Link>.</td></tr>
        </tbody>
      </table>
      <p className="muted">Text messages only — no voice, video or file sharing.</p>

      <h2>Something wrong?</h2>
      <p>If someone breaks these rules, stop the conversation, archive it, and leave an honest review after your session.</p>
      <p><Link href="/conversations">Go to my conversations →</Link></p>
    </main>
  );
}
