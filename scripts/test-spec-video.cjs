// Run against the static demo with a browser that can decode H.264 and AAC.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:4891/projects/specification/';
const base=new URL(url);
(async()=>{
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?
    {executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'});
  try{
    for(const width of [1440,390]){
      const page=await browser.newPage({viewport:{width,height:width===390?844:960},hasTouch:width===390});
      const issues=[];
      let videos=0;
      page.on('pageerror',err=>issues.push(err.message));
      page.on('request',req=>{
        const u=new URL(req.url());
        if(u.pathname.endsWith('.mp4'))videos++;
        if(u.origin!==base.origin||req.method()!=='GET')issues.push(req.url());
      });
      await page.goto(url);
      await page.click('.gala-consent__accept');
      assert.equal(videos,0,'No video transfer before play');
      await page.click('#watch');
      await page.waitForFunction(()=>document.querySelector('video').currentTime>.15);
      assert(await page.evaluate(()=>{
        const v=document.querySelector('video'),d=document.querySelector('#movie');
        return d.open && !v.paused && v.videoWidth===1920 && v.videoHeight===1080 &&
          Math.abs(v.duration-72)<.2 && d.scrollWidth<=d.clientWidth &&
          document.documentElement.scrollWidth<=innerWidth;
      }));
      for(const cue of [37,51,21,0]){
        await page.click('[data-cue="'+cue+'"]');
        await page.waitForFunction(n=>{
          const v=document.querySelector('video');
          return !v.paused&&!v.seeking&&v.currentTime>n+.16&&v.currentTime<n+4&&
            document.querySelector('[aria-current][data-cue]')?.dataset.cue===String(n);
        },cue);
      }
      const [pdf]=await Promise.all([page.waitForEvent('download'),page.click('a[href="./grid-gap.pdf"]')]);
      assert.equal(pdf.suggestedFilename(),'grid-gap.pdf');
      const path=await pdf.path();
      if(width===390)await page.click('#dismiss');
      else await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!document.querySelector('#movie').open&&document.querySelector('video').paused);
      await page.setInputFiles('#file',path);
      await page.waitForSelector('#result');
      assert.match(await page.textContent('#skipped'),/Разрыв сетки на страницах 3\./);
      assert.equal(await page.locator('tbody tr').count(),68);
      assert.equal(await page.locator('td.flag').count(),29);
      assert.deepEqual(issues,[]);
      console.log('PASS',width,'play, seek, close/pause, sample with a missing line, no third-party requests');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
