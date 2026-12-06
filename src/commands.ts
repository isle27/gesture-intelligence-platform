export const vocabulary = ['Open_Palm', 'Closed_Fist', 'Pointing_Up', 'Thumb_Up', 'Thumb_Down', 'Victory', 'ILoveYou'] as const;
export const registry = {
  live: { count: 'Increment counter' },
  presentation: { next: 'Next slide', previous: 'Previous slide', first: 'First slide', last: 'Last slide' },
  media: { toggle: 'Play / pause', louder: 'Volume up', quieter: 'Volume down', forward: 'Seek forward', backward: 'Seek backward', mute: 'Mute / unmute' },
  canvas: { undo: 'Undo', redo: 'Redo', erase: 'Toggle eraser' },
  navigation: { down: 'Scroll down', up: 'Scroll up' },
} as const;
export type ActionScope = keyof typeof registry;
export type Action = { [K in ActionScope]: keyof typeof registry[K] }[ActionScope];
export type Scope = ActionScope | 'overview' | 'training' | 'lab' | 'history' | 'settings';
export type Mapping = { scope: ActionScope; gesture: string; action: Action; enabled?: boolean };
export type Command = { scope: ActionScope; action: Action; gesture: string; time: number };
export type Signal = { raw: string; label: string; confirmed: boolean; active?: boolean };
export const defaultMappings: Mapping[] = [
  { scope: 'live', gesture: 'Closed_Fist', action: 'count' },
  { scope: 'presentation', gesture: 'Thumb_Up', action: 'next' },
  { scope: 'presentation', gesture: 'Thumb_Down', action: 'previous' },
  { scope: 'media', gesture: 'Victory', action: 'toggle' },
  { scope: 'media', gesture: 'Thumb_Up', action: 'louder' },
  { scope: 'media', gesture: 'Thumb_Down', action: 'quieter' },
  { scope: 'canvas', gesture: 'Victory', action: 'undo' },
  { scope: 'canvas', gesture: 'ILoveYou', action: 'erase' },
  { scope: 'navigation', gesture: 'Thumb_Up', action: 'up' },
  { scope: 'navigation', gesture: 'Thumb_Down', action: 'down' },
];

export class CommandRouter {
  private scope?: Scope;
  private neutralSince?: number;
  private ready = false;
  private last = -Infinity;
  private lastVisible = -Infinity;
  private pending?: string;
  feedback = 'Show a relaxed hand to begin.';
  reset() {
    this.neutralSince = undefined;
    this.ready = false;
    this.pending = undefined;
  }
  update(scope: Scope, armed: boolean, signals: readonly Signal[], mappings: readonly Mapping[], time: number, cooldown: number): Command | undefined {
    if (scope !== this.scope) {
      this.reset();
      this.scope = scope;
    }
    if (!armed) {
      this.reset();
      return;
    }
    if (!signals.length) {
      this.neutralSince = undefined;
      this.pending = undefined;
      if (time - this.lastVisible > 275) this.reset();
      this.feedback = 'Tracking lost. Release your gesture, then show one hand.';
      return;
    }
    if (time - this.lastVisible > 275) this.reset();
    this.lastVisible = time;
    const local = mappings.filter(mapping => mapping.scope === scope && mapping.enabled !== false);
    const occupied = signals.some(signal => local.some(mapping => mapping.gesture === signal.raw));
    if (!occupied) {
      this.pending = undefined;
      this.neutralSince ??= time;
      if (time - this.neutralSince >= 100) this.ready = true;
      this.feedback = this.ready ? 'Ready for a mapped pose.' : 'Relax your hand briefly between commands.';
      return;
    }
    this.neutralSince = undefined;
    if (!this.ready) {
      this.feedback = 'Release the pose to repeat.';
      return;
    }
    const candidates = local.filter(mapping => signals.some(s => s.raw === mapping.gesture && s.label === mapping.gesture &&
      (s.confirmed || s.active && this.pending === mapping.gesture)));
    if (candidates.length !== 1) {
      this.pending = undefined;
      this.feedback = candidates.length > 1 ? 'Rejected: conflicting gestures.' :
        signals.some(s => local.some(mapping => mapping.gesture === s.raw && s.label === s.raw))
          ? 'Detected: hold the pose briefly.' : 'Rejected: pose score or stability is low.';
      return;
    }
    const [mapping] = candidates;
    this.pending = mapping.gesture;
    if (time - this.last < cooldown) {
      this.feedback = 'Confirmed: waiting for the repeat interval.';
      return;
    }
    this.ready = false;
    this.pending = undefined;
    this.last = time;
    this.feedback = 'Confirmed: ' + mapping.gesture.replaceAll('_',' ');
    return { ...mapping, time };
  }
}

export type PointerFrame = { id: number; x: number; y: number; pinched: boolean; pointing: boolean };
export type Interaction = { run?: (action: Action) => boolean | Promise<boolean>; pointer?: (frame?: PointerFrame) => void };
