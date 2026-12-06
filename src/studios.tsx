import { useEffect, useRef, useState } from 'react';
import type { Action } from './commands';
import { placePointer, useInteraction, type SurfaceProps } from './surface';

const demo = [
  ['Kinetic Interface', 'Touchless interaction', 'Move between slides with thumbs up and thumbs down.'],
  ['From motion to action', 'Local computer vision', 'The camera supplies hand landmarks. A confirmed gesture becomes an action in the current workspace.'],
  ['Try it yourself', 'Presentation controls', 'Point to use the virtual pointer.'],
];
type Slide = { id: string; title: string; url?: string; demo?: string[] };

export function Presentation({ target }: SurfaceProps) {
  const [slides, setSlides] = useState<Slide[]>(demo.map((entry, i) => ({ id: String(i), title: entry[0], demo: entry })));
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState<number>();
  const [seconds, setSeconds] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const laser = useRef<HTMLDivElement>(null);
  const [annotate, setAnnotate] = useState(false);
  const [ink, setInk] = useState<Record<string, { x: number; y: number }[][]>>({});
  const stroke = useRef<{ slide: string; id: number; points: { x: number; y: number }[] } | null>(null);
  const ready = useRef(false);
  const urls = useRef<string[]>([]);
  const mounted = useRef(true);
  const slide = slides[index];
  useEffect(() => () => { mounted.current = false; urls.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  useEffect(() => {
    if (!started) return;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, [started]);
  const navigate = (action: Action) => {
    const next = action === 'first' ? 0 : action === 'last' ? slides.length - 1 : action === 'next' ? index + 1 : action === 'previous' ? index - 1 : index;
    if (next === index || next < 0 || next >= slides.length) return false;
    setIndex(next);
    return true;
  };
  function finishInk() {
    const path = stroke.current;
    stroke.current = null;
    stage.current?.querySelector('[data-annotation-live]')?.setAttribute('points', '');
    if (path?.points.length) setInk(all => ({ ...all, [path.slide]: [...(all[path.slide] ?? []), path.points] }));
  }
  function inkPoint(id: number, x: number, y: number, begin: boolean) {
    if (begin) { finishInk(); stroke.current = { slide: slide.id, id, points: [] }; }
    const path = stroke.current;
    if (!path || path.id !== id || path.slide !== slide.id) return;
    const last = path.points.at(-1);
    if (last && Math.hypot(x - last.x, y - last.y) > .18) { finishInk(); return; }
    path.points.push({ x, y });
    const polyline = stage.current?.querySelector('[data-annotation-live]');
    polyline?.setAttribute('points', path.points.map(p => p.x * 1000 + ',' + p.y * 1000).join(' '));
  }
  useInteraction(target, { run: navigate, pointer: frame => {
    placePointer(laser.current, frame && (frame.pointing || annotate && frame.pinched) ? frame : undefined);
    if (!annotate || !frame?.pinched) {
      ready.current = !!frame && annotate;
      if (stroke.current?.id !== -1) finishInk();
      return;
    }
    inkPoint(frame.id, frame.x, frame.y, ready.current);
    ready.current = false;
  } });
  async function importSlides(files: File[]) {
    setLoading(true);
    setNotice('');
    try {
      const next: Slide[] = [];
      for (const file of files) {
        if (file.size > 50_000_000) throw Error('Each slide file must be 50 MB or smaller.');
        const pages = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
          ? await (await import('./pdf')).renderPdf(file) : file.type.startsWith('image/') ? [file] : [];
        if (!pages.length) throw Error('Choose an image or PDF.');
        if (!mounted.current) return;
        pages.forEach((page, i) => {
          const url = URL.createObjectURL(page);
          urls.current.push(url);
          next.push({ id: crypto.randomUUID(), title: pages.length > 1 ? file.name + ' · ' + (i + 1) : file.name, url });
        });
      }
      if (next.length) { setSlides([...slides, ...next]); setIndex(slides.length); }
    } catch (error) { if (mounted.current) setNotice(String(error)); }
    finally { if (mounted.current) setLoading(false); }
  }
  function reorder(delta: number) {
    const next = index + delta;
    if (next < 0 || next >= slides.length) return;
    const reordered = [...slides];
    [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
    setSlides(reordered);
    setIndex(next);
  }
  return <>
    <div className="toolbar">
      <label className="file-control">Import slides <input type="file" multiple accept="application/pdf,image/*" disabled={loading} onChange={e => void importSlides(Array.from(e.target.files ?? []))} /></label>
      <button onClick={() => { setStarted(Date.now()); setSeconds(0); void stage.current?.requestFullscreen().catch(error => setNotice(String(error))); }}>Present fullscreen</button>
      <label>Zoom <input type="range" aria-label="Slide zoom" min="1" max="2.5" step=".1" value={zoom} onChange={e=>setZoom(+e.target.value)}/><span>{Math.round(zoom*100)}%</span></label>
      <button aria-pressed={annotate} onClick={() => { finishInk(); ready.current = false; setAnnotate(!annotate); }}>Annotate</button>
      <button onClick={() => { stroke.current = null; setInk(value => ({ ...value, [slide.id]: [] })); }}>Clear slide ink</button>
      {started && <span>Elapsed {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
    </div>
    {loading && <p>Rendering local slides…</p>}
    {notice && <p role="alert">{notice}</p>}
    <div className="slide-stage" ref={stage} tabIndex={0} aria-label="Presentation slide" onKeyDown={e => {
      const action = { ArrowLeft: 'previous', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key] as Action | undefined;
      if (action) { e.preventDefault(); navigate(action); }
    }}>
      {slide.url ? <img src={slide.url} alt={slide.title} style={{transform: `scale(${zoom})`}} /> : <div className="demo-slide"><p>{slide.demo?.[1]}</p><h3>{slide.title}</h3><p>{slide.demo?.[2]}</p></div>}
      <svg className="slide-ink" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"
        style={{ pointerEvents: annotate ? 'auto' : 'none' }}
        onPointerDown={event => {
          if (!annotate) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const box = event.currentTarget.getBoundingClientRect();
          inkPoint(-1, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, true);
        }}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const box = event.currentTarget.getBoundingClientRect();
          inkPoint(-1, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, false);
        }} onLostPointerCapture={finishInk}>
        {(ink[slide.id] ?? []).map((points, i) => <polyline key={i} points={points.map(p => p.x * 1000 + ',' + p.y * 1000).join(' ')} />)}
        <polyline data-annotation-live points="" />
      </svg>
      <div ref={laser} className="cursor laser" hidden />
    </div>
    <div className="toolbar">
      {([['first','First'],['previous','Previous'],['next','Next'],['last','Last']] as const).map(([action, label]) => <button key={action} onClick={() => navigate(action)}>{label}</button>)}
      <span>{index + 1} / {slides.length}</span>
      <button onClick={() => reorder(-1)} disabled={!index}>Move earlier</button><button onClick={() => reorder(1)} disabled={index === slides.length - 1}>Move later</button>
    </div>
    <div className="slide-strip">{slides.map((item, i) => <button aria-current={i === index} key={item.id} onClick={() => setIndex(i)}>
      {item.url && <img src={item.url} alt="" />}{i + 1} · {item.title}
    </button>)}</div>
  </>;
}

export function Media({ target }: SurfaceProps) {
  const demoMedia = { url: import.meta.env.BASE_URL + 'demo/motion.webm', title: 'Motion study' };
  const [source, setSource] = useState(demoMedia);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const format = (time: number) => Math.floor(time/60) + ':' + String(Math.floor(time%60)).padStart(2,'0');
  const [error, setError] = useState('');
  const [rate, setRate] = useState(1);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => () => { if (source.url.startsWith('blob:')) URL.revokeObjectURL(source.url); }, [source]);
  const run = async (action: Action) => {
    const video = player.current;
    if (!video || !source || video.error) return false;
    try {
      if (action === 'toggle') {
        if (video.paused) await video.play(); else video.pause();
      } else if (action === 'mute') video.muted = !video.muted;
      else if (action === 'louder' || action === 'quieter') {
        const volume = Math.max(0, Math.min(1, video.volume + (action === 'louder' ? .1 : -.1)));
        if (volume === video.volume) return false;
        video.volume = volume;
      } else if (action === 'forward' || action === 'backward') {
        if (!Number.isFinite(video.duration)) return false;
        const next = Math.max(0, Math.min(video.duration, video.currentTime + (action === 'forward' ? 10 : -10)));
        if (Math.abs(next-video.currentTime) < .05) return false;
        video.currentTime = next;
      } else return false;
      setError('');
      return true;
    } catch (failure) {
      setError(failure instanceof DOMException && failure.name === 'NotAllowedError'
        ? 'Select Play once to allow playback in this browser.' : String(failure));
      return false;
    }
  };
  useInteraction(target, { run });
  return <>
    <div className="toolbar media-source">
      <label className="file-control">Open local audio or video <input type="file" accept="audio/*,video/*" onChange={e => {
        const file = e.target.files?.[0];
        if (file) { setSource({ url: URL.createObjectURL(file), title: file.name }); setError(''); }
        e.target.value='';
      }} /></label>
      <button disabled={source.url === demoMedia.url} onClick={() => {setSource(demoMedia);setError('');}}>Use demo clip</button>
      <span className="source-title">{source.title}</span>
    </div>
    <video className="media-player" ref={player} src={source.url} playsInline preload="metadata"
      onLoadStart={() => { setElapsed(0); setDuration(0); setPlaying(false); }}
      onLoadedMetadata={e => { const video=e.currentTarget; video.playbackRate=rate; setDuration(Number.isFinite(video.duration)?video.duration:0); }}
      onDurationChange={e => setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)}
      onTimeUpdate={e => setElapsed(e.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onVolumeChange={e => {setVolume(e.currentTarget.volume);setMuted(e.currentTarget.muted);}}
      onError={() => setError('This browser could not decode the media file.')} />
    <div className="transport">
      <div className="timeline"><span>{format(elapsed)}</span>
        <input type="range" aria-label="Seek" min="0" max={duration || 1} step=".1" value={Math.min(elapsed,duration)} disabled={!duration}
          onChange={e=>{if(player.current){player.current.currentTime=+e.target.value;setElapsed(+e.target.value);}}}/>
        <span>{format(duration)}</span></div>
      <div className="toolbar">
        <button aria-label="Play / pause" onClick={()=>void run('toggle')}>{playing?'Pause':'Play'}</button>
        <button onClick={()=>void run('backward')}>Back 10 s</button><button onClick={()=>void run('forward')}>Forward 10 s</button>
        <button aria-label="Volume −" onClick={()=>void run('quieter')}>−</button>
        <label className="volume-track">Volume <input type="range" min="0" max="1" step=".01" value={volume}
          onChange={e=>{if(player.current)player.current.volume=+e.target.value;}}/></label>
        <button aria-label="Volume +" onClick={()=>void run('louder')}>+</button>
        <button aria-label="Mute" aria-pressed={muted} onClick={()=>void run('mute')}>{muted?'Unmute':'Mute'}</button>
        <label>Speed <select value={rate} onChange={e=>{const value=+e.target.value;setRate(value);if(player.current)player.current.playbackRate=value;}}>
          {[.5,.75,1,1.25,1.5,2].map(value=><option key={value} value={value}>{value}×</option>)}</select></label>
        <button onClick={()=>void player.current?.requestFullscreen()?.catch(()=>setError('Fullscreen is unavailable.'))}>Fullscreen</button>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}
