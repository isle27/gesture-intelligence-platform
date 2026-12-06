import { expect, it } from 'vitest';
import { CommandRouter, defaultMappings, type Scope } from './commands';

it('routes only fresh confirmations to the armed active workspace and requires release', () => {
  const router = new CommandRouter();
  const update = (scope: Scope, t: number, gesture = 'None', armed = true) =>
    router.update(scope, armed, [{ raw: gesture, label: gesture, confirmed: true }], defaultMappings, t, 100);
  update('presentation', 0);
  update('presentation', 130);
  expect(update('presentation', 230, 'Thumb_Up')?.action).toBe('next');
  expect(update('presentation', 600, 'Thumb_Up')).toBeUndefined();
  expect(update('media', 700, 'Thumb_Up')).toBeUndefined();
  update('media', 720);
  update('media', 850);
  expect(update('media', 900, 'Thumb_Up')?.action).toBe('louder');
  update('media', 925, 'None', false);
  expect(update('media', 1200, 'Victory')).toBeUndefined();
});

it('keeps a confirmed pose pending through cooldown and dispatches it only once', () => {
  const router = new CommandRouter();
  const update = (time: number, raw = 'None', confirmed = false, active = false) =>
    router.update('media', true, [{ raw, label: raw, confirmed, active }], defaultMappings, time, 350);

  update(0);
  update(100);
  expect(update(150, 'Victory', true)?.action).toBe('toggle');
  update(200);
  update(300);
  expect(update(400, 'Victory', true)).toBeUndefined();
  expect(router.feedback).toContain('waiting');
  expect(update(500, 'Victory', false, true)?.action).toBe('toggle');
  expect(update(600, 'Victory', false, true)).toBeUndefined();
});
