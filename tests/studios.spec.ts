import { expect, test } from '@playwright/test';

function testPdf() {
  const content = 'BT /F1 18 Tf 25 70 Td (Local PDF fixture) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += (i + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return offset;
  });
  const xref = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += 'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf);
}

test('renders local PDF, saves a drawing, and serves branded assets', async ({ page, context }, info) => {
  await page.goto('/');
  const icon = page.locator('link[type="image/svg+xml"]');
  const url = await icon.getAttribute('href');
  expect(await (await page.request.get(new URL(url!, page.url()).href)).text()).toContain('#86e1cd');
  if (info.project.name === 'production') {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto(new URL('?offline=studio', page.url()).href);
  }
  await page.getByRole('button', { name: 'Presentation', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'From motion to action' })).toBeVisible();
  await page.getByLabel('Import slides').setInputFiles({ name: 'slides.pdf', mimeType: 'application/pdf', buffer: testPdf() });
  const slide = page.locator('.slide-stage img');
  await expect(slide).toHaveAttribute('alt', 'slides.pdf');
  await expect.poll(() => slide.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100);

  await page.getByRole('navigation').getByRole('button', { name: 'Air Canvas', exact: true }).click();
  const canvas = page.locator('.drawing canvas');
  await expect(canvas).toBeVisible();
  await canvas.click({ position: { x: 100, y: 60 } });
  const hasInk = () => canvas.evaluate((node: HTMLCanvasElement) => node.getContext('2d')!
    .getImageData(0, 0, node.width, node.height).data.some((n, i) => i % 4 === 3 && n > 0));
  await expect.poll(hasInk).toBe(true);
  await page.getByRole('button', { name: 'Media', exact: true }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Air Canvas', exact: true }).click();
  await expect.poll(hasInk).toBe(true);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(hasInk).toBe(false);
});

test('routes a synthetic confirmed pose to the visible studio and suppresses held repeats', async ({ page }, info) => {
  test.skip(info.project.name !== 'production');
  const script = `
    let neutral = 0;
    self.onmessage = ({ data }) => {
      if (data.type === 'init') { self.postMessage({ type: 'ready' }); return; }
      data.image.close();
      const label = neutral++ < 35 ? 'None' : 'Thumb_Up';
      const category = name => ({ categoryName: name, displayName: '', score: .96, index: 0 });
      const points = Array.from({ length: 21 }, (_, i) => ({ x: .4 + i * .004, y: .4 + i * .006, z: 0 }));
      self.postMessage({ type: 'result', frame: { time: data.time, latency: 0, result: {
        landmarks: [points], worldLandmarks: [], handedness: [[category('Right')]], gestures: [[category(label)]]
      } } });
    };
  `;
  await page.route(/inference\.worker-.*\.js$/, route => route.fulfill({ contentType: 'text/javascript', body: script }));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 480;
      const stream = canvas.captureStream(20);
      const timer = window.setInterval(() => {
        if (stream.getVideoTracks()[0].readyState === 'ended') window.clearInterval(timer);
        else canvas.getContext('2d')!.fillRect(0, 0, 640, 480);
      }, 50);
      return stream;
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Presentation', exact: true }).click();
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.getByRole('heading', { name: 'From motion to action' })).toBeVisible();
  await expect(page.locator('.action-feedback')).toHaveText(/Thumb Up.*Next slide/);
  await expect(page.getByRole('heading', { name: 'From motion to action' })).toBeVisible();
  await page.getByRole('button', { name: 'Media', exact: true }).click();
  await expect(page.locator('.feedback [role=status]:first-child')).toContainText('Camera active');
  await page.keyboard.press('Escape');
});
test('plays imported audio offline and applies media controls', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'production');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto(new URL('?offline=media', page.url()).href);
  await page.getByRole('navigation').getByRole('button', { name: 'Media' }).click();
  const audio = Buffer.alloc(44 + 16_000 * 4);
  audio.write('RIFF', 0); audio.writeUInt32LE(audio.length - 8, 4);
  audio.write('WAVEfmt ', 8); audio.writeUInt32LE(16, 16); audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22); audio.writeUInt32LE(8_000, 24); audio.writeUInt32LE(16_000, 28);
  audio.writeUInt16LE(2, 32); audio.writeUInt16LE(16, 34); audio.write('data', 36);
  audio.writeUInt32LE(audio.length - 44, 40);
  await page.getByLabel('Open local audio or video').setInputFiles({ name: 'local.wav', mimeType: 'audio/wav', buffer: audio });
  const player = page.locator('.media-player');
  await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.duration)).toBe(4);
  await page.getByRole('button', { name: 'Play / pause' }).click();
  await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  expect(await player.evaluate((video: HTMLVideoElement) => video.muted)).toBe(true);
});

