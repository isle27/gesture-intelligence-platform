export type PairSample = { time: number; ids: readonly [number, number]; separation: number; palms: number; open: boolean };
export function spread(samples: readonly PairSample[]) {
  const first = samples[0], last = samples.at(-1);
  if (!first || !last || samples.length < 4) return null;
  const duration = last.time - first.time;
  if (duration < 160 || duration > 750 || first.palms <= 0) return null;
  const direction = Math.sign(last.separation - first.separation);
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i], previous = samples[i - 1];
    if (!sample.open || sample.ids[0] !== first.ids[0] || sample.ids[1] !== first.ids[1] ||
        Math.abs(sample.palms / first.palms - 1) > .25) return null;
    if (previous && (sample.time <= previous.time || sample.time - previous.time > 140 ||
        direction * (sample.separation - previous.separation) < -.15 * first.palms)) return null;
  }
  const travel = Math.abs(last.separation - first.separation) / first.palms;
  if (travel < .9 || travel / (duration / 1000) < 1.5) return null;
  return direction > 0 ? 'Spread' : 'Contraction';
}

export type RotationSample = { time: number; angle: number; palmScale: number; open: boolean };
export function rotation(samples: readonly RotationSample[]) {
  const first = samples[0], last = samples.at(-1);
  if (!first || !last || samples.length < 4 || first.palmScale <= 0 ||
      last.time - first.time < 150 || last.time - first.time > 650) return null;
  let net = 0, path = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i], previous = samples[i - 1];
    if (!sample.open || Math.abs(sample.palmScale / first.palmScale - 1) > .25) return null;
    if (!previous) continue;
    if (sample.time <= previous.time || sample.time - previous.time > 140) return null;
    const delta = Math.atan2(Math.sin(sample.angle - previous.angle), Math.cos(sample.angle - previous.angle));
    path += Math.abs(delta);
    net += delta;
  }
  if (Math.abs(net) < Math.PI / 3 || Math.abs(net) < .85 * path) return null;
  return net > 0 ? 'Clockwise' : 'Counterclockwise';
}
