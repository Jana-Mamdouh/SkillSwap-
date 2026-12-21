'use client';
// Real-time feature: HTTP SHORT POLLING (every 5 seconds).
//  - no filters  -> GET /skills/recent?since=<newest createdAt we already have>  (only new skills come back)
//  - with filters -> GET /skills?... (re-fetch the filtered list)
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Category, SKILLS_API, Skill, readData } from '@/lib/api';

const POLL_MS = 5000;
type Filters = { q: string; level: string; type: string; categoryId: string };
const EMPTY: Filters = { q: '', level: '', type: '', categoryId: '' };

function toQuery(f: Filters) {
  const p = new URLSearchParams({ limit: '100' });
  (Object.keys(f) as (keyof Filters)[]).forEach((k) => f[k] && p.set(k, f[k]));
  return p.toString();
}

export default function ExplorePolling({ initialSkills, categories }: { initialSkills: Skill[]; categories: Category[] }) {
  const [skills, setSkills] = useState<Skill[]>(initialSkills);
  const [input, setInput] = useState<Filters>(EMPTY);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [error, setError] = useState('');
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const skillsRef = useRef(skills);
  skillsRef.current = skills;
  const catName = (id: string) => categories.find((c) => c._id === id)?.name ?? 'Unknown';
  const hasFilters = Object.values(filters).some(Boolean);

  // debounce the typed filters
  useEffect(() => { const t = setTimeout(() => setFilters(input), 300); return () => clearTimeout(t); }, [input]);

  const fetchFull = useCallback(async (f: Filters) => {
    setSkills(await readData<Skill[]>(await fetch(`${SKILLS_API}/skills?${toQuery(f)}`, { cache: 'no-store' })));
  }, []);

  const pollOnce = useCallback(async (f: Filters, active: boolean) => {
    try {
      if (active) {
        await fetchFull(f);
      } else {
        const cur = skillsRef.current;
        const since = cur.length ? cur.reduce((m, s) => (s.createdAt > m ? s.createdAt : m), cur[0].createdAt) : new Date(0).toISOString();
        const fresh = await readData<Skill[]>(await fetch(`${SKILLS_API}/skills/recent?since=${encodeURIComponent(since)}`, { cache: 'no-store' }));
        const add = fresh.filter((n) => !cur.some((o) => o._id === n._id));
        if (add.length) {
          setSkills((old) => [...add, ...old]);
          setNewIds((old) => new Set([...old, ...add.map((s) => s._id)]));
        }
      }
      setError(''); setLastCheck(new Date());
    } catch (e) { setError(e instanceof Error ? e.message : 'Polling error'); }
  }, [fetchFull]);

  // when the filters change: refetch right away, then poll every 5 seconds
  const first = useRef(true);
  useEffect(() => {
    const active = Object.values(filters).some(Boolean);
    if (first.current) first.current = false; else pollOnce(filters, true).catch(() => {});
    const timer = setInterval(() => pollOnce(filters, active), POLL_MS);
    return () => clearInterval(timer);
  }, [filters, pollOnce]);

  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setInput({ ...input, [k]: e.target.value });

  return (
    <>
      <div className="card">
        <div className="grid">
          <input placeholder="Search skills (e.g. Python)" value={input.q} onChange={set('q')} aria-label="Search" />
          <select value={input.categoryId} onChange={set('categoryId')} aria-label="Category">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <select value={input.level} onChange={set('level')} aria-label="Level">
            <option value="">Any level</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option>
          </select>
          <select value={input.type} onChange={set('type')} aria-label="Type">
            <option value="">Offered & wanted</option><option value="offered">Offered</option><option value="wanted">Wanted</option>
          </select>
        </div>
        {hasFilters && <button className="secondary" onClick={() => setInput(EMPTY)}>Clear filters</button>}
      </div>
      <p className="muted">
        Live: checking for new skills every 5 seconds{lastCheck ? ` — last check ${lastCheck.toLocaleTimeString()}` : ''}.
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      {skills.length === 0 && <p>No skills found.</p>}
      <div className="grid">
        {skills.map((s) => (
          <article className="card" key={s._id}>
            <h3>{s.title} {newIds.has(s._id) && <span className="tag new">New</span>}</h3>
            <p>{s.description}</p>
            <span className="tag">{s.level}</span><span className="tag">{s.type}</span><span className="tag">{catName(s.categoryId)}</span>
            <p><Link href={`/skills/${s._id}`}>View details →</Link></p>
          </article>
        ))}
      </div>
    </>
  );
}
