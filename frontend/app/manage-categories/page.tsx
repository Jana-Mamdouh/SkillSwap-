'use client';
// Rendering method: CSR — create / edit / delete categories and view the skills of a category
// (the skills list comes from Categories Service -> Skills Service).
import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES_API, Category, Skill, authHeaders, readData } from '@/lib/api';

export default function ManageCategories() {
  const [cats, setCats] = useState<Category[]>([]);
  const [form, setForm] = useState({ name: '', description: '' });
  const [editing, setEditing] = useState('');
  const [message, setMessage] = useState('');
  const [openId, setOpenId] = useState('');
  const [catSkills, setCatSkills] = useState<Skill[]>([]);

  const load = useCallback(async () => setCats(await readData<Category[]>(await fetch(`${CATEGORIES_API}/categories`, { cache: 'no-store' }))), []);
  useEffect(() => { load().catch((e) => setMessage(e.message)); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await readData(await fetch(editing ? `${CATEGORIES_API}/categories/${editing}` : `${CATEGORIES_API}/categories`, {
        method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(form),
      }));
      setForm({ name: '', description: '' }); setEditing(''); setMessage('Saved successfully'); await load();
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Error'); }
  }
  async function remove(id: string) {
    if (!confirm('Delete this category?')) return;
    try { await readData(await fetch(`${CATEGORIES_API}/categories/${id}`, { method: 'DELETE', headers: authHeaders() })); setMessage('Deleted'); await load(); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Error'); }
  }
  async function toggleSkills(id: string) {
    if (openId === id) { setOpenId(''); return; }
    try { setCatSkills(await readData<Skill[]>(await fetch(`${CATEGORIES_API}/categories/${id}/skills`, { cache: 'no-store' }))); setOpenId(id); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Error'); }
  }

  return (
    <main className="container">
      <h1>Categories</h1>
      <form className="card" onSubmit={submit}>
        <h2>{editing ? 'Edit Category' : 'Create Category'}</h2>
        <label>Name<input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Description<textarea required maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <button type="submit">{editing ? 'Update' : 'Create'}</button>
        {editing && <button type="button" className="secondary" onClick={() => { setEditing(''); setForm({ name: '', description: '' }); }}>Cancel</button>}
        <p aria-live="polite">{message}</p>
      </form>
      <div className="grid">
        {cats.map((c) => (
          <article className="card" key={c._id}>
            <h3>{c.name}</h3><p>{c.description}</p>
            <p>
              <button onClick={() => { setEditing(c._id); setForm({ name: c.name, description: c.description }); }}>Edit</button>
              <button className="secondary" onClick={() => toggleSkills(c._id)}>{openId === c._id ? 'Hide skills' : 'View skills'}</button>
              <button className="danger" onClick={() => remove(c._id)}>Delete</button>
            </p>
            {openId === c._id && (catSkills.length ? <ul>{catSkills.map((s) => <li key={s._id}>{s.title} <span className="muted">({s.type}, {s.level})</span></li>)}</ul> : <p className="muted">No skills in this category.</p>)}
          </article>
        ))}
      </div>
    </main>
  );
}
