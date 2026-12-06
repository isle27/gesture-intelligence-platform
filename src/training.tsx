import { useEffect, useState, type RefObject } from 'react';
import { profileReport, validProfile, type Example, type Profile } from './learning';
import { download, loadRecord, saveRecord } from './storage';

export function GestureStudio({ latest, profile, setProfile, liveLabel }: {
  latest: RefObject<number[] | null>; profile?: Profile; setProfile: (profile: Profile) => void; liveLabel: string;
}) {
  const [examples, setExamples] = useState<Example[]>([]);
  const [label, setLabel] = useState('');
  const [session, setSession] = useState('Session 1');
  const [holdout, setHoldout] = useState('');
  const [method, setMethod] = useState<1 | 3>(3);
  const [status, setStatus] = useState('');
  const [loaded, setLoaded] = useState(false);
  const sessions = [...new Set(examples.map(e => e.session))];
  useEffect(() => {
    let current = true;
    void loadRecord<Example[]>('examples').then(value => {
      if (current) { setExamples(value ?? []); setLoaded(true); }
    }).catch(error => { if (current) { setStatus(String(error)); setLoaded(true); } });
    return () => { current = false; };
  }, []);
  function save(next: Example[]) {
    setExamples(next);
    void saveRecord('examples', next).catch(error => setStatus(String(error)));
  }
  function collect(name: string) {
    if (!latest.current || !name.trim() || !session.trim()) { setStatus('Show one clear hand and enter a class and session name.'); return; }
    if (examples.length >= 2000) { setStatus('Delete samples before collecting more.'); return; }
    save([...examples, { id: crypto.randomUUID(), feature: [...latest.current], label: name.trim(), session: session.trim() }]);
    setStatus('Landmark sample saved.');
  }
  async function persist(next: Profile) {
    if (!validProfile(next)) { setStatus('A valid profile needs separate training and holdout sessions.'); return; }
    try { await saveRecord('profile', next); setProfile(next); setStatus('Profile saved locally.'); }
    catch (error) { setStatus(String(error)); }
  }
  const report = profile && profileReport(profile);
  return <>
    <p className="hint">Capture at different distances and orientations. Use a separate recording session for evaluation. Capture several neutral poses as well.</p>
    <div className="toolbar">
      <label>Class <input value={label} maxLength={32} onChange={e => setLabel(e.target.value)} /></label>
      <label>Recording session <input value={session} maxLength={48} onChange={e => setSession(e.target.value)} /></label>
      <button disabled={!loaded} onClick={() => collect(label)}>Capture pose</button>
      <button disabled={!loaded} onClick={() => collect('None')}>Capture neutral</button>
    </div>
    <details><summary>Samples ({examples.length})</summary>
      <ul className="sample-list">{examples.map(example => <li key={example.id}>{example.label} · {example.session}
        <button onClick={() => save(examples.filter(e => e.id !== example.id))}>Delete</button></li>)}</ul>
    </details>
    <div className="toolbar">
      <label>Holdout session <select value={holdout} onChange={e => setHoldout(e.target.value)}><option value="">Choose session</option>{sessions.map(name => <option key={name}>{name}</option>)}</select></label>
      <label>Neighbors <select value={method} onChange={e => setMethod(+e.target.value === 1 ? 1 : 3)}><option value="1">1</option><option value="3">3</option></select></label>
      <button disabled={sessions.length < 2 || !holdout} onClick={() => void persist({ version: 1, examples, method, holdout })}>Fit and evaluate</button>
      <button disabled={!profile} onClick={() => { if (profile) download(new Blob([JSON.stringify(profile)], { type: 'application/json' }), 'kinetic-gesture-profile.json'); }}>Export profile</button>
      <label>Import profile <input type="file" accept=".json,application/json" onChange={async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          if (file.size > 5_000_000) throw Error('Profile must be smaller than 5 MB.');
          const data: unknown = JSON.parse(await file.text());
          if (!validProfile(data)) throw Error('Invalid gesture profile.');
          await persist(data);
        } catch (error) { setStatus(String(error)); }
      }} /></label>
    </div>
    <p role="status">{status}</p><p>Live personalized pose · {liveLabel}</p>
    {report && <><p>Holdout examples {report.samples} · Macro F1 {report.macroF1?.toFixed(3) ?? 'Unavailable'}</p><ScoreTable report={report} /></>}
  </>;
}

export function ScoreTable({ report }: { report: ReturnType<typeof profileReport> }) {
  return <table><thead><tr>{['Class','Samples','Precision','Recall','F1'].map(value => <th key={value}>{value}</th>)}</tr></thead><tbody>
    {report.perGesture.map(row => <tr key={row.label}><th>{row.label}</th><td>{row.support}</td>
      {[row.precision, row.recall, row.f1].map((value, i) => <td key={i}>{value?.toFixed(3) ?? '—'}</td>)}</tr>)}
  </tbody></table>;
}
