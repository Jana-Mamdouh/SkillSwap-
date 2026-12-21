'use client';
// Rendering method: CSR — the user adds / edits / deletes their own skills in the browser.
import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES_API, Category, SKILLS_API, Skill, authHeaders, getCurrentUserId, readData } from '@/lib/api';

const blank = { title: '', description: '', categoryId: '', level: 'Beginner', type: 'offered' };

export default function ManageSkills() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState('');
  const [message, setMessage] = useState('');
  const [userId, setUserId] = useState('');

  const load = useCallback(async () => {
    const [s, c] = await Promise.all([
      fetch(`${SKILLS_API}/skills/mine`, { headers: authHeaders(), cache: 'no-store' }).then(readData<Skill[]>),
      fetch(`${CATEGORIES_API}/categories`, { cache: 'no-store' }).then(readData<Category[]>),
    ]);
    setSkills(s); setCats(c);
  }, []);

  useEffect(() => { setUserId(getCurrentUserId()); load().catch((e) => setMessage(e.message)); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage('Saving...');
    try {
      const url = editing ? `${SKILLS_API}/skills/${editing}` : `${SKILLS_API}/skills`;
      await readData(await fetch(url, { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(form) }));
      setForm(blank); setEditing(''); setMessage('Saved successfully'); await load();
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Error'); }
  }

  async function remove(id: string) {
    if (!confirm('Delete this skill?')) return;
    try { await readData(await fetch(`${SKILLS_API}/skills/${id}`, { method: 'DELETE', headers: authHeaders() })); setMessage('Deleted'); await load(); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Error'); }
  }

  const catName = (id: string) => cats.find((c) => c._id === id)?.name ?? 'Unknown';

  return (
    <main className="container">
      <h1>Manage My Skills</h1>
      <p className="muted">Add skills you can teach or skills you want to learn. Acting as: <strong>{userId}</strong></p>
      <form className="card" onSubmit={submit}>
        <h2>{editing ? 'Edit Skill' : 'Add a Skill'}</h2>
        <label>Skill name<input required maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label>Description<textarea required maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <label>Category
          <select required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            <option value="">Choose category</option>
            {cats.map((c) => <option value={c._id} key={c._id}>{c.name}</option>)}
          </select>
        </label>
        {cats.length === 0 && <p className="muted">No categories yet — create one in the Categories page first.</p>}
        <label>Level
          <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
            {['Beginner', 'Intermediate', 'Advanced'].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label>Type
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="offered">Offered — I can teach</option>
            <option value="wanted">Wanted — I want to learn</option>
          </select>
        </label>
        <button type="submit">{editing ? 'Update Skill' : 'Add Skill'}</button>
        {editing && <button type="button" className="secondary" onClick={() => { setEditing(''); setForm(blank); }}>Cancel</button>}
        <p aria-live="polite">{message}</p>
      </form>

      <h2>My Skills</h2>
      {skills.length === 0 && <p className="muted">You have not added any skills yet.</p>}
      <div className="grid">
        {skills.map((s) => (
          <article className="card" key={s._id}>
            <h3>{s.title}</h3><p>{s.description}</p>
            <span className="tag">{s.level}</span><span className="tag">{s.type}</span><span className="tag">{catName(s.categoryId)}</span>
            <p>
              <button onClick={() => { setEditing(s._id); setForm({ title: s.title, description: s.description, categoryId: s.categoryId, level: s.level, type: s.type }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
              <button className="danger" onClick={() => remove(s._id)}>Delete</button>
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}
