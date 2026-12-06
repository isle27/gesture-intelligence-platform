import type { ActionScope } from './commands';
export type Workspace = Exclude<ActionScope,'live'>;
type Pose = 'victory' | 'thumb-up' | 'thumb-down' | 'point' | 'pinch' | 'love';
type Instruction = [pose: Pose, name: string, instruction: string, result: string];
const thumbs: [Instruction,Instruction] = [
  ['thumb-up','Thumbs up','Fold your fingers and hold your thumb upright.',''],
  ['thumb-down','Thumbs down','Fold your fingers and point your thumb toward the floor.',''],
];
const point: Instruction = ['point','Point','Extend your index finger. Keep the other fingers relaxed.','Moves the pointer'];
const guides: Record<Workspace,Instruction[]> = {
  media: [['victory','Victory','Hold your index and middle fingers in a V.','Play / pause'],
    [...thumbs[0].slice(0,3),'Volume up'] as Instruction,[...thumbs[1].slice(0,3),'Volume down'] as Instruction],
  presentation: [[...thumbs[0].slice(0,3),'Next slide'] as Instruction,[...thumbs[1].slice(0,3),'Previous slide'] as Instruction,
    point],
  canvas: [point,['pinch','Pinch to draw','Touch thumb and index finger. Move while held, then separate them to finish.','Draw / erase'],
    ['victory','Victory','Hold your index and middle fingers in a V.','Undo'],
    ['love','Thumb, index and little finger','Extend those three fingers and fold the middle and ring fingers.','Toggle eraser']],
  navigation: [point,['pinch','Pinch and release','Pinch over a topic and release over the same topic. Drag vertically while pinched to scroll.','Select / drag'],
    [...thumbs[0].slice(0,3),'Scroll up'] as Instruction,[...thumbs[1].slice(0,3),'Scroll down'] as Instruction],
};
const palm = 'M10 27 6 17q-1-3 2-3l4 4V8q1-3 3-1v8-11q2-3 4 0v10-8q2-3 4 0v10-5q2-3 4 0v9l-4 7z';
const thumb = 'M8 25V14l4-2 2-7q4-1 4 3v6h6q3 0 2 4l-2 7H8';
const paths: Partial<Record<Pose,string>> = {
  victory:'M9 26l-2-7q-1-3 2-4l4 4-3-13q0-3 3-2l4 12 4-12q3-1 3 2l-3 13v7z',
  point:'M10 26v-9l3-2V5q1-3 4-1v12l5 1q3 0 3 4v5z',
  love:'M9 27l-3-9q-1-3 2-4l4 2V5q2-3 4 0v12h6l2-9q3-2 3 1l-1 14-4 4z',
  'thumb-up':thumb, 'thumb-down':thumb,
};
function PoseDrawing({ pose }: {pose:Pose}) {
  return <svg className={'pose-art pose-'+pose} viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {pose==='pinch' ? <>
      <path d="M9 28v-9q1-3 4-2l4 2 6-4q3-2 4 1t-2 5l-4 7"/>
      <path className="pinch-finger" d="M13 17l-3-7q0-4 3-4l7 8"/>
      <circle cx="20" cy="16" r="2" className="pinch-point"/>
    </> : <g className="pose-motion"><path d={paths[pose] ?? palm} transform={pose==='thumb-down' ? 'rotate(180 18 16)' : undefined}/></g>}
  </svg>;
}
export function GestureGuide({ workspace }: {workspace:Workspace}) {
  return <ol className="gesture-guide">{guides[workspace].map(([pose,name,instructions,action]) =>
    <li key={pose}><PoseDrawing pose={pose}/><div><strong>{name} <small>{action}</small></strong><span>{instructions}</span></div></li>)}</ol>;
}
