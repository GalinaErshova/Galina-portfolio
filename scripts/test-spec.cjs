// Usage: node scripts/test-spec.cjs [URL]. Uses only the public training PDF.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:4891/projects/specification/';
const base=new URL(url);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:940}});
    const problems=[];
    page.on('pageerror',err=>problems.push(err.message));
    page.on('request',req=>{
      const u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==base.origin)problems.push(req.method()+' '+u.origin);
    });
    await page.addInitScript(()=>localStorage.setItem('galaershova-consent',
      JSON.stringify({version:2,savedAt:Date.now(),analytics:true,personalData:true})));
    await page.goto(url);
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
    assert(await fits());
    await page.click('#sample');
    await page.waitForSelector('#result',{timeout:60000});
    assert.equal(await page.locator('tbody tr').count(),68);
    assert.equal(await page.locator('td.flag').count(),29);
    assert.match(await page.textContent('#pages'),/3, 4, 5/);
    const values=await page.locator('tbody tr').evaluateAll(rows=>rows.map(row=>
      Array.from(row.querySelectorAll('td'),cell=>cell.textContent)));
    assert.equal(values.flat().filter(Boolean).length,407);
    assert.deepEqual(values[1],['1','Вентилятор канальный','ВК-25','24101','Север','шт.','8','','']);
    assert(values[11].every(s=>!s));
    await page.click('#next');
    assert.equal(await page.textContent('#value'),'КВ-100');
    await page.click('td.flag button');
    assert.equal(await page.textContent('#value'),'ВК-25');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
    assert.match(download.suggestedFilename(),/\.xlsx$/);
    const chunks=[];
    for await(const chunk of await download.createReadStream())chunks.push(chunk);
    const output=await page.evaluate(async bytes=>{
      const book=new window.ExcelJS.Workbook();
      await book.xlsx.load(Uint8Array.from(bytes));
      const so=book.getWorksheet('СО'),review=book.getWorksheet('Проверка');
      return {images:review.getImages().length,highlight:so.getCell('C6').fill.fgColor.argb,
        values:Array.from({length:so.rowCount-4},(_,i)=>Array.from({length:9},(_,j)=>
          so.getCell(i+5,j+1).text))};
    },[...Buffer.concat(chunks)]);
    assert.equal(output.images,29);
    assert.equal(output.highlight,'FFFFE2A0');
    assert.deepEqual(output.values,values);
    await page.setViewportSize({width:390,height:844});
    assert(await fits());
    await page.click('#clear');
    assert.equal(await page.locator('tbody tr').count(),0);
    assert(await fits());
    await page.setInputFiles('#file',{name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('bad')});
    await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('формате PDF'));
    await page.click('#sample');
    await page.click('#cancel');
    await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('остановлен'));
    const bytes=await page.evaluate(async()=>Array.from(new Uint8Array(await (await fetch('./example.pdf')).arrayBuffer())));
    // Remove a middle and the penultimate rule at both rendering scales.
    await page.evaluate(()=>{
      const original=CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData=function(...args){
        const image=original.apply(this,args);
        if([1787,4764].includes(image.width)){
          const stride=image.width*4;
          for(const rule of [12,19,23]){
            const y=Math.round((368+111*rule)*image.width/4764);
            image.data.fill(255,(y-4)*stride,(y+5)*stride);
          }
        }
        return image;
      };
    });
    await page.setInputFiles('#file',{name:'<test>.pdf',mimeType:'application/pdf',buffer:Buffer.from(bytes)});
    await page.waitForSelector('#result',{timeout:60000});
    assert.equal(await page.textContent('#source'),'<test>.pdf');
    assert.match(await page.textContent('#skipped'),/Разрыв сетки на страницах 3, 4, 5/);
    const [warned]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
    const second=[];
    for await(const item of await warned.createReadStream())second.push(item);
    const warning=await page.evaluate(async bytes=>{
      const book=new window.ExcelJS.Workbook();
      await book.xlsx.load(Uint8Array.from(bytes));
      return book.getWorksheet('СО').getCell('A2').text;
    },[...Buffer.concat(second)]);
    assert.match(warning,/Разрыв сетки на страницах 3, 4, 5/);
    assert.equal(await page.locator('tbody tr').count(),68);
    assert(await fits());
    assert.deepEqual(problems,[]);
    console.log('PASS 6 pages, 68 rows, 407 cells, XLSX round trip, 29 crops, interrupted grids in UI and XLSX, cancel, invalid file, local file, mobile and no third-party requests.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
