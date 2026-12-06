import { useEffect, useRef, useState } from 'react';
import type { Action, PointerFrame } from './commands';
import { download, loadRecord, saveRecord } from './storage';
import { placePointer, useInteraction, type SurfaceProps } from './surface';
type Mark = { x: number; y: number };
type Stroke = { points: Mark[]; color: string; width: number; erase: boolean };
const width = 960, height = 540;
const colors = ['#86e1cd', '#f5f4eb', '#f5bc79', '#a1bdfd', '#ed97ac'];

function paint(ctx: CanvasRenderingContext2D, stroke: Stroke, start = 0) {
  ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
  ctx.lineWidth = stroke.width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = ctx.fillStyle = stroke.color;
  const first = stroke.points[start];
  ctx.beginPath();
  if (stroke.points.length === 1) {
    ctx.arc(first.x * width, first.y * height, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(first.x * width, first.y * height);
    for (const { x, y } of stroke.points.slice(start + 1)) ctx.lineTo(x * width, y * height);
    ctx.stroke();
  }
}

export function AirCanvas({ target, feedback }: SurfaceProps & {feedback?: (message: string) => void}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const redo = useRef<Stroke[]>([]);
  const current = useRef<{ id: number; stroke: Stroke } | undefined>(undefined);
  const pinchReady = useRef(false);
  const [color, setColor] = useState(colors[0]);
  const [brush, setBrush] = useState(6);
  const [erase, setErase] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');

  function redraw() {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    strokes.current.forEach(stroke => paint(ctx, stroke));
  }
  function persist() {
    void saveRecord('artwork', strokes.current).catch(() => setNotice('Artwork could not be saved on this device.'));
  }
  function finish() {
    if (!current.current) return;
    current.current = undefined;
    persist();
  }
  useEffect(() => {
    let active = true;
    void loadRecord<Stroke[]>('artwork').then(saved => {
      if (!active) return;
      strokes.current = saved ?? [];
      redraw();
      setReady(true);
    }).catch(() => {
      if (active) { setReady(true); setNotice('Artwork storage is unavailable.'); }
    });
    return () => { active = false; };
  }, []);
  function append(id: number, point: Mark, begin: boolean) {
    if (!ready) return;
    if (begin) {
      finish();
      const stroke = { points: [point], color, width: brush, erase };
      current.current = { id, stroke };
      strokes.current.push(stroke);
      redo.current = [];
    }
    const entry = current.current;
    const ctx = canvas.current?.getContext('2d');
    if (!entry || entry.id !== id || !ctx) return;
    const points = entry.stroke.points;
    if (!begin) {
      const last = points.at(-1)!;
      if (Math.hypot(point.x - last.x, point.y - last.y) > .17) { finish(); return; }
      points.push(point);
    }
    paint(ctx, entry.stroke, Math.max(0, points.length - 2));
  }
  function run(action: Action) {
    finish();
    if (action === 'erase') { setErase(value => !value); return true; }
    if (action !== 'undo' && action !== 'redo') return false;
    const from = action === 'undo' ? strokes.current : redo.current;
    const to = action === 'undo' ? redo.current : strokes.current;
    const stroke = from.pop();
    if (!stroke) return false;
    to.push(stroke);
    redraw(); persist();
    return true;
  }
  useInteraction(target, { run, pointer: frame => {
    placePointer(dot.current, frame);
    if (!frame?.pinched) {
      pinchReady.current = !!frame;
      if (current.current?.id !== -1) finish();
      return;
    }
    const begin = pinchReady.current;
    pinchReady.current = false;
    if (current.current && current.current.id !== frame.id) { finish(); return; }
    append(frame.id, frame, begin);
    if (begin && current.current) feedback?.(erase ? "Pinch ? Erasing" : "Pinch ? Drawing");
  } });
  return <>
    <div className="toolbar">
      <label>Ink <select value={color} onChange={e => setColor(e.target.value)}>{colors.map((value, i) =>
        <option key={value} value={value}>{['Mint','Chalk','Amber','Blue','Rose'][i]}</option>)}</select></label>
      <label>Brush size <input type="range" min="2" max="36" value={brush} onChange={e => setBrush(+e.target.value)} /></label>
      <button aria-pressed={erase} onClick={() => run('erase')}>Eraser</button>
      <button onClick={() => run('undo')}>Undo</button><button onClick={() => run('redo')}>Redo</button>
      <button onClick={() => { if (ready && confirm('Clear the saved drawing?')) { finish(); strokes.current = []; redo.current = []; redraw(); persist(); } }}>Clear drawing</button>
      <button onClick={() => canvas.current?.toBlob(blob => { if (blob) download(blob, 'kinetic-drawing.png'); })}>Export PNG</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    <div className="drawing">
      <canvas ref={canvas} width={width} height={height} aria-label="Air Canvas" onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const box = e.currentTarget.getBoundingClientRect();
        append(-1, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }, true);
      }} onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const box = e.currentTarget.getBoundingClientRect();
        append(-1, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height }, false);
      }} onLostPointerCapture={finish} onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); run(event.shiftKey ? 'redo' : 'undo'); }
      }} tabIndex={0} />
      <div ref={dot} className="cursor" hidden />
    </div>
  </>;
}

export function Navigation({ target, feedback }: SurfaceProps & { feedback?: (message: string) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const topics = [
    ['Camera privacy','The camera feed is processed in your browser. Frames and landmarks stay on this device.'],
    ['Presentation controls','Point to place the pointer. Raise or lower your thumb to change slides.'],
    ['Air drawing','Bring your thumb and index finger together to draw. Release to lift the brush.'],
    ['Media gestures','Hold Victory to toggle playback. Use the playback buttons to seek.'],
    ['Offline use','After an initial visit, the service worker can serve the app and its model from the local cache.'],
    ['Pause gesture control','Stop the camera button and Escape both release the camera immediately.'],
    ['Choose a workspace','Select Media, Presentation, Air Canvas or Navigation in the header.'],
  ];
  const frame = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: number; element: HTMLElement | null; x: number; y: number; scroll: number; dragged: boolean } | undefined>(undefined);
  const hovered = useRef<HTMLElement | undefined>(undefined);
  const released = useRef(false);
  function pointer(point?: PointerFrame) {
    placePointer(dot.current, point);
    hovered.current?.classList.remove('virtual-hover');
    hovered.current = undefined;
    if (!point || !frame.current) { held.current = undefined; released.current = false; return; }
    const box = frame.current.getBoundingClientRect();
    if (dot.current) dot.current.style.top = (point.y * box.height + frame.current.scrollTop) + 'px';
    const x = box.left + point.x * box.width, y = box.top + point.y * box.height;
    const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('button[data-touchless]') ?? null;
    if (element && frame.current.contains(element)) {
      hovered.current = element;
      element.classList.add('virtual-hover');
    }
    if (point.pinched) {
      if (released.current && !held.current) {
        held.current = { id: point.id, element: hovered.current ?? null, x, y, scroll: frame.current.scrollTop, dragged: false };
      }
      const down = held.current;
      if (down?.id === point.id && (down.dragged || Math.abs(down.y - y) > 25)) {
        down.dragged = true;
        frame.current.scrollTop = down.scroll + down.y - y;
      }
      released.current = false;
      return;
    }
    const down = held.current;
    held.current = undefined;
    released.current = true;
    if (down?.id === point.id && !down.dragged && down.element === hovered.current && down.element) {
      down.element.click();
      feedback?.('Pinch ? '+down.element.textContent?.slice(0,-1));
    }
  }
  function run(action: Action) {
    if (!frame.current || action !== 'up' && action !== 'down') return false;
    const old = frame.current.scrollTop;
    frame.current.scrollTop += action === 'up' ? -160 : 160;
    return old !== frame.current.scrollTop;
  }
  useInteraction(target, { pointer, run });
  return <>
  <div className="toolbar" aria-label="Reading controls">
    <button onClick={() => run('up')}>Scroll up</button>
    <button onClick={() => run('down')}>Scroll down</button>
  </div>
  <div className="navigation-frame" ref={frame} aria-label="Touchless reading area">
    <div className="reading">
      <p className="hint">Point at a topic, then pinch and release to open it. Pinch and drag, use thumbs up or down, or use the scroll buttons.</p>
      {topics.map(([heading,body],index) => <article key={heading}>
        <button data-touchless aria-expanded={open===index} onClick={() => {
          setOpen(open===index ? null : index);
        }}>{heading}<span aria-hidden="true">{open===index ? '?' : '+'}</span></button>
        {open===index && <p>{body}</p>}
      </article>)}
    </div>
    <div ref={dot} className="cursor" hidden />
  </div>
  </>;
}
