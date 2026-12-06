import { useState } from 'react';
import { evaluate, type Trial } from './evaluation';
import { ScoreTable } from './training';
import { registry, vocabulary, type Action, type ActionScope, type Mapping } from './commands';
import { download } from './storage';

export function MappingEditor({ mappings, gestures, update }: { mappings: Mapping[]; gestures: string[]; update: (m: Mapping[]) => void }) {
  const [scope, setScope] = useState<ActionScope>('presentation');
  const [gesture, setGesture] = useState<string>('Thumb_Up');
  const [action, setAction] = useState<Action>('next');
  const [status, setStatus] = useState('');
  return <>
    <h3>Gesture mappings</h3>
    <div className="toolbar">
      <label>Workspace <select value={scope} onChange={e => {
        const next = e.target.value as ActionScope;
        setScope(next); setAction(Object.keys(registry[next])[0] as Action);
      }}>{Object.keys(registry).map(key => <option key={key}>{key}</option>)}</select></label>
      <label>Gesture <select value={gesture} onChange={e => setGesture(e.target.value)}>{[...vocabulary, ...gestures].map(label => <option key={label}>{label}</option>)}</select></label>
      <label>Action <select value={action} onChange={e => setAction(e.target.value as Action)}>{Object.entries(registry[scope]).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <button onClick={() => {
        if (mappings.some(m => m.scope === scope && m.gesture === gesture)) { setStatus('Remove the existing workspace mapping for this gesture first.'); return; }
        update([...mappings, { scope, gesture, action }]); setStatus('Mapping saved.');
      }}>Add mapping</button>
    </div>
    <p role="status">{status}</p>
    <ul className="sample-list">{mappings.filter(m => m.scope === scope).map(mapping => <li key={mapping.gesture}>
      <span>{mapping.gesture} / {mapping.action}</span><label><input type="checkbox" checked={mapping.enabled !== false}
        onChange={e => update(mappings.map(m => m === mapping ? { ...m, enabled: e.target.checked } : m))} /> Enabled</label>
      <button onClick={() => update(mappings.filter(m => m !== mapping))}>Remove</button>
    </li>)}</ul>
  </>;
}

export function Lab({ sample, active }: { active: boolean; sample: () => Pick<Trial, 'predicted' | 'detectedHands'> }) {
  const [trialLabel, setTrialLabel] = useState<string>(vocabulary[0]);
  const [trials, setTrials] = useState<Trial[]>([]);
  const report = evaluate(trials, vocabulary);
  return <>
    <p className="hint">Select the target pose, hold it until recognition settles, then capture one trial. Record missed trials as well.</p>
    <div className="toolbar">
      <label>Prompt <select value={trialLabel} onChange={e => setTrialLabel(e.target.value)}>
        {[...vocabulary, 'Unknown hand', 'No hand'].map(label => <option key={label}>{label}</option>)}
      </select></label>
      <button disabled={!active} onClick={() => setTrials([...trials, {
        expected: trialLabel === 'No hand' || trialLabel === 'Unknown hand' ? 'None' : trialLabel,
        expectedHands: trialLabel === 'No hand' ? 0 : 1, ...sample(),
      }])}>Capture evaluation trial</button>
      <button disabled={!trials.length} onClick={() => download(new Blob([JSON.stringify({ trials, report })], { type: 'application/json' }), 'kinetic-evaluation.json')}>Export JSON</button>
      <button disabled={!trials.length} onClick={() => download(new Blob([
        'expected,predicted,expectedHands,detectedHands\n' + trials.map(t => [t.expected, t.predicted, t.expectedHands, t.detectedHands].join(',')).join('\n'),
      ], { type: 'text/csv' }), 'kinetic-evaluation.csv')}>Export CSV</button>
    </div>
    <p>Trials {report.samples} · Macro F1 {report.macroF1?.toFixed(3) ?? 'Unavailable'} · Visible hands detected {report.detection.successes}/{report.detection.trials}</p>
    {trials.length > 0 && <><ScoreTable report={report} /><details><summary>Confusion matrix</summary>
      <table><thead><tr><th>Expected / predicted</th>{report.labels.map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{report.matrix.map((row, i) => <tr key={report.labels[i]}><th>{report.labels[i]}</th>{row.map((n, j) => <td key={j}>{n}</td>)}</tr>)}</tbody></table>
    </details></>}
  </>;
}

export type SessionSummary = { started: string; seconds: number; frames: number; interruptions: number; raw: Record<string, number>; confirmed: Record<string, number>; actions: string[]; workspaces: string[]; latency?: number };
export function History({ sessions, clear }: { sessions: SessionSummary[]; clear: () => void }) {
  return <>
    <div className="toolbar"><button disabled={!sessions.length} onClick={() => download(new Blob([JSON.stringify(sessions)], { type: 'application/json' }), 'kinetic-history.json')}>Export history</button>
      <button disabled={!sessions.length} onClick={() => { if (confirm('Delete local session history?')) clear(); }}>Delete history</button></div>
    {!sessions.length && <p>Completed camera sessions appear here.</p>}
    {sessions.map((s, i) => <details key={s.started + i}><summary>{new Date(s.started).toLocaleString()} · {s.seconds} s · {s.actions.length} actions</summary>
      <p>{s.frames} inference results · {s.interruptions} tracking interruptions · {s.workspaces.join(', ')}</p>
      {s.latency !== undefined && <p>Most recent confirmation {s.latency.toFixed(1)} ms</p>}
      <h3>Confirmed poses</h3>
      {Object.entries(s.confirmed).map(([label, count]) => <div className="bar" key={label}><span>{label}</span><meter min={0} max={Math.max(1, ...Object.values(s.confirmed))} value={count} /><span>{count}</span></div>)}
      <p>Raw frame counts: {Object.entries(s.raw).map(([label,n]) => label + ' ' + n).join(', ') || 'No visible hand'}</p>
      <p>{s.actions.join(' · ')}</p>
    </details>)}
  </>;
}
