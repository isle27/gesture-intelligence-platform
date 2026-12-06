import { planar, type Point } from './geometry';

function angle(a: Point, b: Point, c: Point, aspect: number) {
  const u = [(a.x-b.x)*aspect,a.y-b.y,(a.z-b.z)*aspect];
  const v = [(c.x-b.x)*aspect,c.y-b.y,(c.z-b.z)*aspect];
  const length = Math.hypot(...u)*Math.hypot(...v);
  if (length < 1e-8) return Math.PI;
  return Math.acos(Math.max(-1,Math.min(1,u.reduce((sum,value,i)=>sum+value*v[i],0)/length)));
}
export function thumbEvidence(points: Point[], aspect: number, label: string) {
  if (label !== 'Thumb_Up' && label !== 'Thumb_Down') return false;
  const palm = (planar(points[0],points[9],aspect)+planar(points[5],points[17],aspect))/2;
  const dy = points[4].y-points[2].y, dx = (points[4].x-points[2].x)*aspect;
  const folded = [5,9,13,17].filter(i => angle(points[i],points[i+1],points[i+3],aspect)<2.3).length;
  return palm >= .025 && Math.abs(dy)>=.52*palm && Math.abs(dy)>=1.3*Math.abs(dx)
    && (dy<0)===(label==='Thumb_Up') && folded>=3 && angle(points[2],points[3],points[4],aspect)>=2.5;
}
