'use client';
// Create a group discussion (optionally public = listed on Public Community Discussions).
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CONVERSATIONS_API, Conversation, authHeaders, readData } from '@/lib/api';

export default function NewDiscussionForm({ defaultPublic = false }: { defaultPublic?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [people, setPeople] = useState('');
  const [isPublic, setIsPublic] = useState(defaultPublic);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const participantIds = people.split(',').map((p) => p.trim()).filter(Boolean);
      const c = await readData<Conversation>(await fetch(`${CONVERSATIONS_API}/conversations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ title: title.trim(), description: description.trim(), participantIds, isPublic }),
      }));
      router.push(`/live-chat?c=${c._id}`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create the discussion'); setBusy(false); }
  }

  if (!open) return <button onClick={() => setOpen(true)}>＋ New group discussion</button>;
  return (
    <form className="card" onSubmit={create}>
      <h3 style={{ marginTop: 0 }}>New group discussion</h3>
      <label>Title<input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Python learners" /></label>
      <label>Description<input maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is it about?" /></label>
      <label>Add people (user ids, comma separated)<input value={people} onChange={(e) => setPeople(e.target.value)} placeholder="bob, carol" /></label>
      <label className="row"><input type="checkbox" style={{ width: 'auto', margin: 0 }} checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} /> Public — show it on Community Discussions so anyone can read and join</label>
      <button type="submit" disabled={busy || !title.trim()}>{busy ? 'Creating…' : 'Create'}</button>
      <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel</button>
      {error && <p role="alert" className="error">{error}</p>}
    </form>
  );
}
