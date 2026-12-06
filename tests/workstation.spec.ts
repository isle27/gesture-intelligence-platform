import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('native simulated camera executes real inference and releases tracks on repeated stop', async ({ page }) => {
  await page.goto('/');
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.getByRole('button', { name: 'Start camera' }).click();
    await expect(page.locator('.feedback [role=status]:first-child')).toContainText('Camera active', { timeout: 20_000 });
    await expect(page.getByText('No tracked hands')).toBeVisible();
    const track = await page.evaluateHandle(() => (document.querySelector<HTMLVideoElement>('.viewfinder video')!.srcObject as MediaStream).getTracks()[0]);
    await page.keyboard.press('Escape');
    expect(await track.evaluate(t => t.readyState)).toBe('ended');
    await track.dispose();
    await expect(page.locator('.feedback [role=status]:first-child')).toHaveText('Camera off');
  }
});

test('recognizes a CC0 photo in the worker, including after production offline reload', async ({ page, context }, info) => {
  await page.addInitScript(async (data) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(30);
      const timer = window.setInterval(() => {
        if (stream.getTracks().every(t => t.readyState === 'ended')) window.clearInterval(timer);
        else ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      }, 33);
      return stream;
    };
  }, 'data:image/jpeg;base64,' + readFileSync('tests/fixtures/thumb.jpg').toString('base64'));
  await page.goto('/');
  if (info.project.name === 'production') {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    page.on('requestfailed', request => console.log(request.url(), request.failure()));
    page.on('console', message => { if (message.type() === 'error') console.log(message.text()); });
    await page.goto(new URL('./?offline=1', page.url()).href);
  }
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('.feedback [role=status]:first-child')).toContainText('Camera active', { timeout: 20_000 });
  await expect(page.getByText(/Model raw · Thumb Up/)).toBeVisible();
  await expect.poll(async () => Number(await page.locator('dd').last().textContent())).toBeGreaterThanOrEqual(4);
  console.log(info.project.name, await page.locator('dl').textContent());
  await page.getByRole('button', { name: 'Stop camera' }).click();
});



test('permission rejection leaves the workstation stopped', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Camera permission denied', 'NotAllowedError'); };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('.feedback [role=status]:first-child')).toContainText('NotAllowedError');
  await expect(page.getByRole('button', { name: 'Start camera' })).toBeEnabled();
  expect(await page.locator('.viewfinder video').evaluate(video => (video as HTMLVideoElement).srcObject)).toBeNull();
});

test('inference continues during a sustained simulated camera session', async ({ page }, info) => {
  test.skip(info.project.name !== 'production');
  await page.goto('/');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('.feedback [role=status]:first-child')).toContainText('Camera active', { timeout: 20_000 });
  await expect.poll(async () => Number(await page.locator('dd').last().textContent()), { timeout: 20_000 }).toBeGreaterThanOrEqual(12);
  console.log('12-second no-hand session', (await page.locator('dl').textContent()).replaceAll('\n', ' '));
  await expect.poll(async () => Number(await page.locator('dd').last().textContent()), { timeout: 30_000 }).toBeGreaterThanOrEqual(30);
  console.log('30-second no-hand session', await page.locator('dl').textContent());
  await page.keyboard.press('Escape');
  await expect(page.locator('.feedback [role=status]:first-child')).toHaveText('Camera off');
});
