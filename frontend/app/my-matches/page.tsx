// Rendering method: SSR — rendered on the server on every request, so the user always sees their latest matches.
// The visitor's identity comes from cookies (set by setSession), so the server can call the Matching Service for THIS user.
import Link from 'next/link';
import RequestExchangeButton from '@/components/RequestExchangeButton';
import { CATEGORIES_API, Category, MATCHING_API, MatchesResult, REASON_TEXT, getJson, readData } from '@/lib/api';
import { getServerAuth } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

type SearchParams = { q?: string; categoryId?: string; level?: string; minScore?: string; mutualOnly?: string };

export default async function MyMatches({ searchParams }: { searchParams: SearchParams }) {
  const auth = getServerAuth();
  const qs = new URLSearchParams();
  (['q', 'categoryId', 'level', 'minScore'] as const).forEach((k) => { const v = searchParams[k]?.trim(); if (v) qs.set(k, v); });
  if (searchParams.mutualOnly === 'true') qs.set('mutualOnly', 'true');

  let result: MatchesResult | null = null;
  let error = '';
  const [categories] = await Promise.all([
    getJson<Category[]>(`${CATEGORIES_API}/categories`, [], { cache: 'no-store' }),
    (async () => {
      try { result = await readData<MatchesResult>(await fetch(`${MATCHING_API}/matches/me?${qs}`, { headers: auth.headers, cache: 'no-store' })); }
      catch (e) { error = e instanceof Error ? e.message : 'Matching Service is unavailable'; }
    })(),
  ]);
  const catName = (id: string) => categories.find((c) => c._id === id)?.name ?? 'Unknown';
  const hasFilters = qs.toString() !== '';
  const data = result as MatchesResult | null;

  return (
    <main className="container">
      <h1>My Matches</h1>
      <p className="muted">
        People who can teach you what you want to learn. Acting as: <strong>{auth.userId}</strong> (<Link href="/login">change</Link>) ·{' '}
        <Link href="/how-matching-works">How does matching work?</Link>
      </p>

      <form className="card" method="get" action="/my-matches">
        <div className="filters">
          <label>Search<input name="q" defaultValue={searchParams.q ?? ''} placeholder="Skill or user" /></label>
          <label>Category
            <select name="categoryId" defaultValue={searchParams.categoryId ?? ''}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </label>
          <label>Their level
            <select name="level" defaultValue={searchParams.level ?? ''}>
              <option value="">Any level</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option>
            </select>
          </label>
          <label>Min score<input name="minScore" type="number" min={0} max={100} defaultValue={searchParams.minScore ?? ''} placeholder="0–100" /></label>
          <label className="check"><input type="checkbox" name="mutualOnly" value="true" defaultChecked={searchParams.mutualOnly === 'true'} /> Mutual exchanges only</label>
        </div>
        <button type="submit">Apply filters</button>
        {hasFilters && <Link href="/my-matches"><button type="button" className="secondary">Clear</button></Link>}
      </form>

      {error && <p role="alert" className="error">Could not load your matches: {error}</p>}
      {data?.stale && <p className="banner">⚠ The Skills Service is unavailable, so this is your last saved list{data.computedAt ? ` (from ${new Date(data.computedAt).toLocaleString()})` : ''}.</p>}
      {data && data.matches.length === 0 && (
        <div className="card">
          <p>No matches{hasFilters ? ' for these filters' : ' yet'}.</p>
          {!hasFilters && <p className="muted">Add skills you <strong>want</strong> to learn in <Link href="/manage-my-skills">Manage My Skills</Link> — matches appear when someone offers them.</p>}
        </div>
      )}

      {data?.matches.map((m) => {
        const giveBack = m.iOffer[0]?.offeredSkill;
        return (
          <article className="card" key={m.partnerId}>
            <div className="row">
              <h2 style={{ margin: 0 }}>{m.partnerId}</h2>
              {m.isMutual ? <span className="tag mutual">⇄ Mutual exchange</span> : <span className="tag">One-way</span>}
            </div>
            <div className="score" title="Matching score out of 100">
              <div className="score-bar"><span style={{ width: `${m.score}%` }} /></div>
              <span className="score-num">{m.score} / 100</span>
            </div>

            <h4>{m.partnerId} can teach you</h4>
            {m.theyOffer.map((p) => (
              <div className="pair" key={p.offeredSkill._id}>
                <p style={{ margin: '0 0 6px' }}>
                  <strong>{p.offeredSkill.title}</strong> <span className="tag">{p.offeredSkill.level}</span><span className="tag">{catName(p.offeredSkill.categoryId)}</span>
                  <span className="muted"> — matches your wish “{p.wantedSkill.title}” · {REASON_TEXT[p.reason]} (+{p.score})</span>
                </p>
                <RequestExchangeButton requestedSkillId={p.offeredSkill._id} requestedSkillTitle={p.offeredSkill.title} partnerId={m.partnerId} offeredSkill={giveBack && { _id: giveBack._id, title: giveBack.title }} />
              </div>
            ))}

            {m.iOffer.length > 0 && (
              <>
                <h4>You can teach {m.partnerId}</h4>
                <p>{m.iOffer.map((p) => <span className="tag" key={p.offeredSkill._id}>{p.offeredSkill.title} → they want “{p.wantedSkill.title}”</span>)}</p>
              </>
            )}
          </article>
        );
      })}
    </main>
  );
}
