import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CameraSession } from './camera';
import { HandEngine, overlay } from './engine';
import { CommandRouter, defaultMappings, registry, type Action, type Interaction } from './commands';
import { defaults } from './protocol';
import { projectX, smoothPointer } from './geometry';
import { AirCanvas, Navigation } from './canvas';
import { Media, Presentation } from './studios';
import { GestureGuide, type Workspace } from './gesture-guide';
import './style.css';

const spaces = { media: 'Media', presentation: 'Presentation', canvas: 'Air Canvas', navigation: 'Navigation' };

function App() {
  const [workspace, setWorkspace] = useState<Workspace>('media');
  const [status, setStatus] = useState('Camera off');
  const [on, setOn] = useState(false);
  const [recognition, setRecognition] = useState('No tracked hands');
  const [action, setAction] = useState('');
  const [gate, setGate] = useState('Camera off.');
  const lease = useRef<number | undefined>(undefined);
  const [metrics, setMetrics] = useState({ camera: '—', inference: '—', median: '—', p95: '—', confirmation: '—', skipped: '0', duration: '0' });
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef<Interaction | null>(null);
  const session = useRef<CameraSession | null>(null);
  const router = useRef(new CommandRouter());
  const current = useRef<Workspace>('media');
  const revision = useRef(0);
  function switchTo(next: Workspace) {
    if (next === current.current) return;
    target.current?.pointer?.();
    router.current.reset();
    revision.current++;
    current.current = next;
    setWorkspace(next);
    setAction('');
    setGate('Show a relaxed hand after switching.');
  }
  function stop(message = 'Camera off') {
    window.clearTimeout(lease.current);
    session.current?.stop();
    session.current = null;
    revision.current++;
    router.current.reset();
    target.current?.pointer?.();
    setOn(false);
    setStatus(message);
    setGate('Camera off.');
    setRecognition('No tracked hands');
    const drawing = canvas.current;
    drawing?.getContext('2d')?.clearRect(0,0,drawing.width,drawing.height);
  }
  useEffect(() => {
    const stopOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') stop(); };
    const stopOnExit = () => stop();
    window.addEventListener('keydown', stopOnEscape);
    window.addEventListener('pagehide', stopOnExit);
    return () => {
      session.current?.stop();
      window.clearTimeout(lease.current);
      window.removeEventListener('keydown', stopOnEscape);
      window.removeEventListener('pagehide', stopOnExit);
    };
  }, []);
  function start() {
    const source = video.current;
    if (!source || session.current) return;
    setOn(true);
    setStatus('Starting camera…');
    let hands = new HandEngine();
    const started = performance.now();
    let windowStart = started, previousCount = 0, results = 0, total = 0;
    let lastLabel = '', lastFeedback = -Infinity, lastAction = -Infinity, epoch = revision.current;
    let pointer: { id: number; x: number; y: number; time: number } | undefined;
    const timings: number[] = [];
    let lastGate = '', gateDue = -Infinity;
    const cancelTracking = () => {
      target.current?.pointer?.();
      router.current.reset();
      revision.current++;
      pointer = undefined;
      setGate('Tracking interrupted. Relax your hand before resuming.');
    };
    let recovering = false;
    const camera = new CameraSession(source, frame => {
      const scope = current.current;
      if (epoch !== revision.current) {
        epoch = revision.current;
        hands = new HandEngine();
        pointer = undefined;
      }
      if (++total === 1 || recovering) { recovering = false; setStatus('Camera active · CPU / WASM'); }
      window.clearTimeout(lease.current);
      lease.current = window.setTimeout(cancelTracking, 450);
      if (performance.now()-frame.time > 450) { cancelTracking(); return; }
      const aspect = source.videoWidth / source.videoHeight;
      const [hand] = hands.update(frame, aspect, { ...defaults, hands: 1, hold: 205, cooldown: 0 });
      if (canvas.current) overlay(canvas.current,source,hand ? [hand] : [],true);
      const label = hand ? [hand.raw.replaceAll('_',' '), hand.score?.toFixed(2)].filter(Boolean).join(' · ') : 'No tracked hands';
      if (label !== lastLabel && frame.time-lastFeedback >= 85) { setRecognition(label); lastLabel = label; lastFeedback = frame.time; }
      function execute(command: Action, gesture: string) {
        const invoke = target.current?.run;
        if (!invoke || frame.time-lastAction < 250) { setGate('Confirmed: waiting for the current action.'); return; }
        const ticket = revision.current;
        lastAction = frame.time;
        void Promise.resolve().then(() => {
          if (ticket !== revision.current) return false;
          return invoke(command);
        }).then(ok => {
          if (ticket !== revision.current) return;
          const titles = registry[scope] as Partial<Record<Action,string>>;
          setAction(ok ? gesture + ' · ' + titles[command] : 'No change · ' + titles[command]);
        }).catch(() => { if (ticket === revision.current) setAction('Action unavailable'); });
      }
      const decision = router.current.update(scope, true, hand ? [{ raw: hand.raw, label: hand.state.label,
        confirmed: hand.state.phase === 'Confirmed', active: hand.state.phase === 'Active' }] : [], defaultMappings, frame.time, 350);
      const gateText = hand?.pinched ? 'Pinch detected · separate fingers to release.' : router.current.feedback;
      if (gateText !== lastGate && frame.time >= gateDue) {
        lastGate = gateText;
        gateDue = frame.time + 90;
        setGate(gateText);
      }
      if (decision) execute(decision.action, decision.gesture.replaceAll('_',' '));
      const tip = hand?.points[8];
      if (hand && tip && (scope === 'presentation' || scope === 'canvas' || scope === 'navigation')) {
        const pointing = hand.raw === 'Pointing_Up' && (hand.score ?? 0) >= .57;
        const project = (value: number) => Math.max(0,Math.min(1,(value-.12)/.76));
        const x = project(projectX(tip.x,true)), y = project(tip.y);
        if (pointer?.id !== hand.id) target.current?.pointer?.();
        const sample = {x,y,z:0};
        const position = pointer?.id === hand.id ? smoothPointer({ ...pointer,z:0 },sample,frame.time-pointer.time) : sample;
        pointer = {id:hand.id,x:position.x,y:position.y,time:frame.time};
        target.current?.pointer?.({...pointer,pinched:hand.pinched,pointing});
      } else {
        if (pointer) target.current?.pointer?.();
        pointer = undefined;
      }
      results++;
      timings.push(frame.latency);
      if (timings.length > 120) timings.shift();
      const now = performance.now();
      if (now-windowStart >= 500) {
        const ordered = [...timings].sort((a,b) => a-b);
        const fmt = (p: number) => ordered[Math.ceil(ordered.length*p)-1].toFixed(1);
        const scale = 1000/(now-windowStart);
        setMetrics({camera:((camera.frames-previousCount)*scale).toFixed(1),inference:(results*scale).toFixed(1),
          median:fmt(.5),p95:fmt(.95),confirmation:hands.events[0]?.latency.toFixed(1) ?? '—',skipped:String(camera.skipped),duration:String(Math.floor((now-started)/1000))});
        windowStart=now; previousCount=camera.frames; results=0;
      }
    }, stop, () => { recovering = true; cancelTracking(); setStatus('Reconnecting hand tracking?'); });
    session.current = camera;
    void camera.start('', {...defaults,hands:1});
  }
  const feedback = (message: string) => setAction(message);
  return <div className="app">
    <header className="masthead">
      <div className="wordmark"><img src={import.meta.env.BASE_URL+'kinetic-mark.svg'} alt="" /><span>Kinetic Interface</span></div>
      <nav aria-label="Workspaces">{(Object.entries(spaces) as [Workspace,string][]).map(([key,name]) =>
        <button key={key} aria-current={workspace===key ? 'page' : undefined} onClick={() => switchTo(key)}>{name}</button>)}</nav>
      <button className="camera-button" onClick={() => on ? stop() : start()}>{on ? 'Stop camera' : 'Start camera'}</button>
    </header>
    <main className="workbench">
      <section className="studio" aria-label={spaces[workspace]}>
        <h1>{spaces[workspace]}</h1>
        {workspace==='media' && <Media target={target}/>}
        {workspace==='presentation' && <Presentation target={target}/>}
        {workspace==='canvas' && <AirCanvas target={target} feedback={feedback}/>}
        {workspace==='navigation' && <Navigation target={target} feedback={feedback}/>}
      </section>
      <aside className="rail">
        <div className="rail-heading"><h2>Gesture controls</h2><small>On-device camera</small></div>
        <div className="viewfinder"><video ref={video} autoPlay muted playsInline/><canvas ref={canvas}/>{!on && <span>Camera preview</span>}</div>
        <div className="feedback"><span role="status">{status}</span><span>{recognition.startsWith('No ') ? recognition : 'Model raw · '+recognition}</span>
          <span className="gate-feedback">{gate}</span>
          <span role="status" className="action-feedback">{action || 'No action yet'}</span></div>
        <GestureGuide workspace={workspace}/>
        <p className="rail-note">Relax your hand between commands. Esc stops the camera.</p>
        <details className="diagnostics"><summary>Camera diagnostics</summary><dl>{Object.entries(metrics).map(([key,value]) =>
          <div key={key}><dt>{({camera:'Camera FPS',inference:'Inference FPS',median:'Median inference (ms)',p95:'P95 inference (ms)',confirmation:'Confirmation (ms)',skipped:'Skipped frames',duration:'Session (s)'})[key]}</dt><dd>{value}</dd></div>)}</dl></details>
      </aside>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('sw.js', new URL(import.meta.env.BASE_URL, location.href))).catch(console.error);
}
