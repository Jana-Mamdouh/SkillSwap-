// Presentational progress bar (works in server and client components).
export default function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className="progress-label"><span>{label ?? 'Progress'}</span><strong>{pct}%</strong></div>
      <div className={`progress${pct >= 100 ? ' done' : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
