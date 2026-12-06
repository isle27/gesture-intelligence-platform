import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function poseStream(page: Page) {
  const data = ['thumb','pinch'].map(name => 'data:image/jpeg;base64,'+readFileSync('tests/fixtures/'+name+'.jpg').toString('base64'));
  await page.addInitScript(images => {
    let pose = { index: 0, angle: 80, x: 0, y: 0 };
    window.addEventListener('fixture-pose', event => { pose = (event as CustomEvent<typeof pose>).detail; });
    navigator.mediaDevices.getUserMedia = async () => {
      const frames = await Promise.all(images.map(async src => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      }));
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      const stream = canvas.captureStream(30);
      const render = setInterval(() => {
        if (stream.getTracks().every(track => track.readyState === 'ended')) { clearInterval(render); return; }
        ctx.fillStyle = '#343434';ctx.fillRect(0,0,640,480);
        ctx.save();
        ctx.translate(320+pose.x,240+pose.y);
        ctx.rotate(pose.angle*Math.PI/180);
        const image = frames[pose.index];
        if (image) ctx.drawImage(image,-320,-240,640,480);
        ctx.restore();
      },33);
      return stream;
    };
  },data);
}
async function pose(page: Page,index: number,angle=0,x=0,y=0) {
  await page.evaluate(detail => window.dispatchEvent(new CustomEvent('fixture-pose',{detail})),{index,angle,x,y});
}
function wav() {
  const audio = Buffer.alloc(44+16_000*4);
  audio.write('RIFF',0);audio.writeUInt32LE(audio.length-8,4);
  audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);
  audio.writeUInt16LE(1,22);audio.writeUInt32LE(8000,24);audio.writeUInt32LE(16000,28);
  audio.writeUInt16LE(2,32);audio.writeUInt16LE(16,34);audio.write('data',36);
  audio.writeUInt32LE(audio.length-44,40);
  return audio;
}
test('real model changes media volume', async ({page},info) => {
  test.skip(info.project.name!=='production');
  await poseStream(page);
  await page.goto('/');
  await page.getByLabel('Open local audio or video').setInputFiles({name:'tone.wav',mimeType:'audio/wav',buffer:wav()});
  await page.getByRole('button',{name:'Volume −'}).click();
  await page.locator('.volume-track input').fill('0.8');
  const media=page.locator('.media-player');
  await expect.poll(()=>media.evaluate((v:HTMLVideoElement)=>v.volume)).toBeLessThan(1);
  await page.getByRole('button',{name:'Start camera'}).click();
  await expect(page.getByText(/Model raw.*None/)).toBeVisible({timeout:20000});
  await expect(page.locator('.gate-feedback')).toHaveText('Ready for a mapped pose.');
  for (const angle of [60,40,20,0]) {
    await pose(page,0,angle);
    await page.waitForTimeout(140);
  }
  await expect.poll(()=>media.evaluate((v:HTMLVideoElement)=>v.volume),{timeout:12000}).toBe(.9);
  await expect(page.locator('.action-feedback')).toContainText('Volume up');
  await page.waitForTimeout(700);
  expect(await media.evaluate((v:HTMLVideoElement)=>v.volume)).toBe(.9);
  await pose(page,0,80);
  await expect(page.getByText(/Model raw.*None/)).toBeVisible();
  await expect(page.locator('.gate-feedback')).toHaveText('Ready for a mapped pose.');
  for (const angle of [60,40,20,0]) {
    await pose(page,0,angle);
    await page.waitForTimeout(140);
  }
  await expect.poll(()=>media.evaluate((v:HTMLVideoElement)=>v.volume),{timeout:12000}).toBe(1);
});
test('real model advances a presentation', async ({page},info) => {
  test.skip(info.project.name!=='production');
  await poseStream(page);
  await page.goto('/');
  await page.getByRole('button',{name:'Presentation',exact:true}).click();
  await page.getByRole('button',{name:'Start camera'}).click();
  await expect(page.getByText(/Model raw.*None/)).toBeVisible({timeout:20000});
  await page.waitForTimeout(750);
  for (const angle of [60,40,20,0]) {
    await pose(page,0,angle);
    await page.waitForTimeout(120);
  }
  await expect(page.getByRole('heading',{name:'From motion to action'})).toBeVisible({timeout:12000});
  await expect(page.locator('.action-feedback')).toContainText('Next slide');
});
test('real model pinch draws on canvas', async ({page},info) => {
  test.skip(info.project.name!=='production');
  await poseStream(page);
  await page.goto('/');
  await page.getByRole('button',{name:'Air Canvas',exact:true}).click();
  await page.getByRole('button',{name:'Start camera'}).click();
  await expect(page.getByText(/Model raw.*None/)).toBeVisible({timeout:20000});
  await pose(page,1);
  await expect(page.locator('.action-feedback')).toContainText('Drawing',{timeout:10000});
  const art = page.locator('.drawing canvas');
  const ink = () => art.evaluate((node:HTMLCanvasElement)=>node.getContext('2d')!.getImageData(0,0,node.width,node.height).data.some((v,i)=>i%4===3&&v>0));
  expect(await ink()).toBe(true);
  await pose(page,-1);
  await expect(page.getByText('No tracked hands')).toBeVisible();
  await expect(page.locator('.drawing .cursor')).toBeHidden();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  expect(await ink()).toBe(false);
  await pose(page,1);
  await expect(page.locator('.drawing .cursor')).toHaveClass(/pressed/);
  expect(await ink()).toBe(false);
  await pose(page,0,80);
  await expect(page.locator('.drawing .cursor')).not.toHaveClass(/pressed/);
  await pose(page,1);
  await expect.poll(ink).toBe(true);
});
test('real model pinch selects touchless content', async ({page},info) => {
  test.skip(info.project.name!=='production');
  await poseStream(page);
  await page.goto('/');
  await page.getByRole('button',{name:'Navigation',exact:true}).click();
  await page.getByRole('button',{name:'Start camera'}).click();
  await expect(page.getByText(/Model raw.*None/)).toBeVisible({timeout:20000});
  const dot=page.locator('.navigation-frame .cursor');
  await expect(dot).toBeVisible();
  await pose(page,1);
  await expect(dot).toHaveClass(/pressed/,{timeout:10000});
  await pose(page,0,80,0,0);
  await expect(dot).not.toHaveClass(/pressed/);
  await expect(page.getByRole('button',{expanded:true})).toHaveCount(1,{timeout:3500});
  await expect(page.locator('.action-feedback')).toContainText('Pinch');
});
