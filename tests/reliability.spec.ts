import { expect, test } from '@playwright/test';

test.describe('worker recovery', ()=>{
test.use({serviceWorkers:'block'});

test('worker stall releases interaction and restarts without replacing the camera track', async ({page},info)=>{
  test.skip(info.project.name!=='production');
  let workers=0;
  await page.route(/inference\.worker-.*\.js$/, route=>{
    const stalled=++workers===1;
    return route.fulfill({contentType:'text/javascript', body:`
      let count=0;
      self.onmessage=({data})=>{
        if(data.type==='init'){self.postMessage({type:'ready'});return;}
        data.image.close();
        if(${stalled} && count++ > 1) return;
        self.postMessage({type:'result',frame:{time:data.time,latency:3,result:{landmarks:[],handedness:[],gestures:[]}}});
      };
    `});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Start camera'}).click();
  const status=page.locator('.feedback [role=status]:first-child');
  await expect(status).toContainText('Camera active');
  const track = ()=>page.locator('.viewfinder video').evaluate((video:HTMLVideoElement)=>(video.srcObject as MediaStream).getVideoTracks()[0].id);
  const id=await track();
  await expect.poll(()=>workers,{timeout:6000}).toBe(2);
  await expect(status).toContainText('Camera active');
  expect(await track()).toBe(id);
  await page.getByRole('navigation').getByRole('button',{name:'Air Canvas',exact:true}).click();
  expect(await track()).toBe(id);
  await page.keyboard.press('Escape');
  await expect(status).toHaveText('Camera off');
});
});

test('built-in demo is playable and seekable offline, and navigation stays visible on a narrow viewport', async ({page,context},info)=>{
  test.skip(info.project.name!=='production');
  await page.setViewportSize({width:390,height:820});
  await page.goto('/');
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto('/?offline=demo');
  const player=page.locator('.media-player');
  await expect.poll(()=>player.evaluate((video:HTMLVideoElement)=>video.duration)).toBeGreaterThan(17);
  await page.getByRole('button',{name:'Forward 10 s'}).click();
  await expect.poll(()=>player.evaluate((video:HTMLVideoElement)=>video.currentTime)).toBeGreaterThan(9);
  await page.getByRole('button',{name:'Play / pause'}).click();
  await expect.poll(()=>player.evaluate((video:HTMLVideoElement)=>video.paused)).toBe(false);
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  expect(await page.getByRole('button',{name:'Start camera'}).boundingBox()).toMatchObject({y:expect.any(Number)});
  const box=await page.getByRole('navigation').boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y+box!.height).toBeLessThan(150);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('navigation').getByRole('button',{name:'Navigation',exact:true}).click();
  const reader = page.locator('.navigation-frame');
  await page.getByRole('button',{name:'Scroll down',exact:true}).click();
  await expect.poll(()=>reader.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Scroll up',exact:true}).click();
  await expect.poll(()=>reader.evaluate(el=>el.scrollTop)).toBe(0);
});
