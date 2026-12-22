// Geometric OCR for a ruled, landscape nine-column drawing. No per-document lookup.
export const columns = ['Позиция', 'Наименование и техническая характеристика',
  'Тип, марка, обозначение документа, опросного листа','Код оборудования, изделия, материала',
  'Завод изготовитель','Единица изм.','Кол-во','Масса ед-цы, кг','Примечания'];

function runs(length, active) {
  const ranges = [];
  for (let i=0; i<length; ) {
    if (!active(i)) { i++; continue; }
    const l=i++;
    while (i<length && active(i)) i++;
    ranges.push([l,i]);
  }
  return ranges;
}
const center = ([a,b]) => Math.floor((a+b)/2);

// Require continuous rules and check relative column proportions, not page numbers.
function grid({data,width:w,height:h}) {
  const black = p => data[p*4+1] < 185;
  const lines = runs(h, y=>{
    let n=0;
    for (let x=0;x<w;x+=3) if (black(y*w+x)) n++;
    return n*3>w*.85;
  }).map(center);
  if (lines.length < 9) return null;
  const [a,b]=lines;
  const gaps=lines.slice(2).map((z,i)=>z-lines[i+1]).sort((a,b)=>a-b);
  const pitch=gaps[Math.floor(gaps.length/2)];
  if (pitch<w*.018 || pitch>w*.03 || b-a<1.6*pitch || b-a>3.1*pitch) return null;
  const y=[b];
  let interrupted=false;
  for (let k=2;k<lines.length;k++) {
    const z=lines[k],start=y.at(-1),gap=z-start;
    if (Math.abs(gap-pitch)>pitch*.12) {
      // A regular row after the gap or continuing verticals distinguish it from a footer.
      const resumes=lines.slice(k+1).some((n,j)=>Math.abs(n-lines[k+j]-pitch)<=pitch*.12);
      if(!resumes){
        const tracks=runs(w,x=>{
          let n=0;
          for(let j=b;j<z;j+=3)if(black(j*w+x))n++;
          return n*3>(z-b)*.97;
        });
        if(tracks.length!==10)break;
      }
      interrupted=true;
      const steps=Math.round(gap/pitch);
      if (steps<2 || steps>3 || Math.abs(gap-steps*pitch)>pitch*.12) break;
      for(let j=1;j<steps;j++)y.push(Math.round(start+j*gap/steps));
    }
    y.push(z);
  }
  if (y.length<8 || y.length>36) return null;
  const x = runs(w, x=>{
    let n=0;
    for (let j=a;j<y.at(-1);j+=3) if(black(j*w+x)) n++;
    return n*3>(y.at(-1)-a)*.94;
  }).map(center);
  const widths=[.051,.329,.127,.101,.177,.038,.038,.038,.101];
  if(x.length!==10 || widths.some((q,i)=>Math.abs(q-(x[i+1]-x[i])/(x[9]-x[0]))>.013)) return null;
  return {x,y,interrupted};
}

function raster(data,w,h) {
  // Density of ink on a normalized 12 by 20 grid.
  const norm=new Float32Array(240);
  for (let j=0;j<20;j++) for(let i=0;i<12;i++){
    const left=Math.round(i*w/12), top=Math.round(j*h/20);
    const right=Math.max(left+1,Math.round((i+1)*w/12));
    const bottom=Math.max(top+1,Math.round((j+1)*h/20));
    let ink=0;
    for(let y=top;y<bottom;y++) for(let x=left;x<right;x++) ink+=data[Math.min(h-1,y)*w+Math.min(w-1,x)];
    norm[j*12+i]=ink/((right-left)*(bottom-top));
  }
  return norm;
}
export function templates(atlas) {
  return atlas.map(([char,w,h,bits])=>{
    const bytes=atob(bits);
    const pixels=Uint8Array.from({length:w*h},(_,i)=>(bytes.charCodeAt(i>>3)>>(7-i%8))&1);
    return {char,w,h,pixels,norm:raster(pixels,w,h)};
  });
}
function match(atlas,pixels,w,h,y,lineHeight,narrow=false) {
  if(w<=6 && h<=7) return {ch:'.',score:0};
  if(h>=8 && h<=15 && w<=7) return {ch:y<lineHeight/2?"'":',',score:0};
  if(h<=5 && w>7) return {ch:'-',score:0};
  const query=raster(pixels,w,h);
  let score=Infinity,ch='?',second=Infinity;
  for(const g of atlas){
    const dh=g.h-h,dw=g.w-w;
    if(Math.abs(dh)>7 || Math.abs(dw)>6) continue;
    let dist=.65*dh*dh+.95*dw*dw;
    for(let i=0;i<240;i++) dist+=(query[i]-g.norm[i])**2;
    if (dist<score) {
      if(g.char!==ch) second=score;
      score=dist; ch=g.char;
    } else if (g.char!==ch) second=Math.min(second,dist);
  }
  // A single leg, a crossbar or the width of an oval distinguish close templates.
  const ink=(x0,x1,y0,y1)=>{
    let n=0;
    for(let i=y0;i<y1;i++)for(let j=x0;j<x1;j++)n+=pixels[i*w+j];
    return n;
  };
  if(h>32 && score<50){
    const mid=Math.floor(w/2);
    if('РR'.includes(ch))ch=ink(mid,w,h-8,h)>5?'R':'Р';
    if('ГFЕ'.includes(ch))ch=ink(mid,w,h-8,h)>8?'Е':
      ink(mid,w,Math.floor(h*.32),Math.floor(h*.67))>7?'F':'Г';
    if('О0D'.includes(ch)){
      const flat=ink(0,4,0,4)+ink(0,4,h-4,h);
      ch=flat>13?'D':w>=(narrow?16:18)?'О':'0';
    }
    if('Фф'.includes(ch))ch=w>=22&&(h<=38||w>22&&h<44)?'Ф':'ф';
  }
  if(score>82) ch='?';
  return {ch,score,margin:second-score};
}

const latin = Object.fromEntries([... 'АВЕКМНОРСТХаеорсухкпт'].map((c,i)=>[c,'ABEKMHOPCTXaeopcyxknt'[i]]));
function script(text) {
  // Resolve visually identical letters only in words with a Latin-only glyph.
  const lat=/[a-lno-zA-Z]/.test(text) && !/[ЁёэЭяЯцшГПУЗДФКлвзчй]/.test(text);
  if(lat)text=text.replaceAll('т','m');
  return text.replace(/[А-Яа-яA-Za-z0-9/.-]+/gu, part=>{
    if(!lat&&/[щлвяГПУЗДФзчй]/.test(part)) return part.replaceAll('u','и').replaceAll('m','т');
    if(!lat&&!/[a-lno-zA-Z]/.test(part.replace(/m/g,''))) return part.replaceAll('m','т');
    if(/^N[эЭ]/.test(part)) return part;
    return [...part].map(ch=>ch==='и'?'u':latin[ch]??ch).join('');
  }).replace(/(\d)х(?=\d|ф)/g,'$1x').replace(/ммх(\d)/g,'ммx$1');
}

function readCell(image,left,top,right,bottom,atlas) {
  const {data,width}=image;
  const w=right-left,h=bottom-top;
  let minX=w,maxX=-1,minY=h,maxY=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(data[((y+top)*width+x+left)*4+1]>=128) continue;
    minX=Math.min(minX,x); maxX=Math.max(maxX,x);
    minY=Math.min(minY,y); maxY=Math.max(maxY,y);
  }
  if(maxX<0) return null;
  const height=maxY-minY+1, span=maxX-minX+1;
  const stride=span+Math.ceil(height*.268)+2;
  const bits=new Uint8Array(stride*height);
  const sums=new Uint16Array(height);
  let section=false;
  for(let y=0;y<height;y++) {
    for(let x=0;x<span;x++){
      if(data[((top+minY+y)*width+minX+left+x)*4+1]>=128) continue;
      bits[y*stride+x+Math.round(y*.268)]=1;
      sums[y]++;
    }
    if(sums[y]>Math.max(65,span*.60)){
      section=true;
      bits.fill(0,y*stride,(y+1)*stride);
      sums[y]=0;
    }
  }
  let cut=0;
  if(height>65){
    cut=Math.floor(height*.4);
    for(let j=cut;j<height*.6;j++) if(sums[j]<sums[cut])cut=j;
  }
  const warnings=new Set();
  const lines=(cut?[[0,cut],[cut+(sums[cut]<3?1:0),height]]:[[0,height]]).map(([a,b])=>{
    const ranges=runs(stride,x=>{
      for(let y=a;y<b;y++)if(bits[y*stride+x])return true;
      return false;
    });
    const widths=ranges.map(([l,r])=>r-l).sort((a,b)=>a-b);
    const narrow=widths.length>7 && widths[Math.floor(widths.length*.68)]<=(cut&&widths.length>16?16:15);
    let text='',prev=-1;
    for(const [l,r] of ranges){
      let t=b,z=a;
      for(let i=a;i<b;i++)for(let j=l;j<r;j++)if(bits[i*stride+j]){
        t=Math.min(t,i); z=Math.max(z,i+1);
      }
      const pixels=new Uint8Array((r-l)*(z-t));
      for(let i=t;i<z;i++)pixels.set(bits.subarray(i*stride+l,i*stride+r),(i-t)*(r-l));
      if ((z-t)*(r-l)<5) continue;
      const {ch,score,margin}=match(atlas,pixels,r-l,z-t,t-a,b-a,narrow);
      if(score>48 || ch==='?') warnings.add('Начертание отличается от образца шрифта.');
      if(margin<.5 && score>18) warnings.add('Схожие начертания символов.');
      if(prev>=0 && l-prev>=12)text+=' ';
      prev=r;
      text+=ch;
    }
    return script(text.replaceAll('ь|','ы').replaceAll("''",'"'));
  });
  const value=lines.join('\n').trim()||'?';
  return {value,section,warnings,box:[left+minX-3,top+minY-3,span+6,height+6]};
}

export function concerns(value,col) {
  const issues=[];
  if(value.includes('?')||value.includes('|')) issues.push('Не удалось однозначно прочесть символ.');
  if(col===6 && !/^\d+(?:[,.]\d+)?$/.test(value)) issues.push('Нестандартная запись количества.');
  if(col===2){
    if(/[ОO]/.test(value) && /0/.test(value) && !value.startsWith('ГОСТ ')) issues.push('Сверьте букву О и нули в обозначении.');
    if(/[З]/.test(value) || value.includes('--'))issues.push('Проверьте букву З, цифру 3 и дефисы.');
    if(/\n/.test(value)) issues.push('Проверьте обе части марки и знаки на переносе.');
    if(/(^|\s)[АВЕКМНОРСТХ-]{2,}\s*\d/.test(value)||/[0-9][ЕE]$/.test(value))issues.push('Кириллица и латиница выглядят одинаково. Уточните алфавит марки.');
    if(/[a-z][A-Z]|[A-Z]{2}[a-z]/.test(value)) issues.push('Сверьте регистр букв в марке.');
  }
  return issues;
}

function fragment(ctx,[x,y,w,h]) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  c.getContext('2d').drawImage(ctx.canvas,x,y,w,h,0,0,w,h);
  const url=c.toDataURL('image/png'); c.width=c.height=0;
  return {url,w,h};
}
function extract(ctx,image,table,atlas,page,offset) {
  const rows=[],flags=[];
  let populated=0;
  for(let i=1;i<table.y.length;i++){
    const values=[];
    let section=false;
    for(let col=0;col<9;col++){
      const c=readCell(image,table.x[col]+5,table.y[i-1]+5,table.x[col+1]-5,table.y[i]-5,atlas);
      values.push(c?.value??null);
      if(!c) continue;
      populated++;
      section||=c.section;
      for(const why of concerns(c.value,col))c.warnings.add(why);
      if(c.warnings.size){
        const address=String.fromCharCode(65+col)+(offset+4+i);
        flags.push({address,page,line:i,col,index:offset+i-1,value:c.value,reason:[...c.warnings].join(' '),
          image:fragment(ctx,c.box)});
      }
    }
    rows.push({values,page,line:i,section});
  }
  return {rows,flags,populated};
}

export async function scan(bytes,progress,signal) {
  const [{getDocument,GlobalWorkerOptions},alphabet]=await Promise.all([
    import('./vendor/pdf.js'),fetch(new URL('alphabet.json',import.meta.url)).then(r=>r.json())
  ]);
  signal?.throwIfAborted();
  GlobalWorkerOptions.workerSrc=new URL('vendor/worker.js',import.meta.url).href;
  const atlas=templates(alphabet);
  const loading=getDocument({data:bytes,isEvalSupported:false,useWasm:false,maxImageSize:18000000,
    disableFontFace:true, useSystemFonts:true,stopAtErrors:true});
  const result={pages:[],rows:[],flags:[],populated:0,skipped:[],interrupted:[]};
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const cancel=()=>{void loading.destroy()};
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    const pdf=await loading.promise;
    result.total=pdf.numPages;
    if(pdf.numPages>80) throw Error('Больше 80 страниц. Разделите комплект на части.');
    for(let n=1;n<=pdf.numPages;n++){
      signal?.throwIfAborted();
      progress(n,pdf.numPages,result.pages.length);
      const page=await pdf.getPage(n);
      try {
        const {width,height}=page.getViewport({scale:1});
        if(!(width/height>1.36 && width/height<1.47))continue;
        // First pass: look for long horizontal lines. Read only candidates at full resolution.
        const render=async scale=>{
          const viewport=page.getViewport({scale:1191/width*scale});
          canvas.width=Math.ceil(viewport.width); canvas.height=Math.ceil(viewport.height);
          await page.render({canvasContext:ctx,viewport}).promise;
          return ctx.getImageData(0,0,canvas.width,canvas.height);
        };
        const preview=await render(1.5);
        const candidate=grid(preview);
        if(!candidate)continue;
        const image=await render(4);
        const table=grid(image);
        if(!table){result.skipped.push(n);continue;}
        const piece=extract(ctx,image,table,atlas,n,result.rows.length);
        if(!piece.populated || piece.flags.length>piece.populated*.55) {
          result.skipped.push(n);continue;
        }
        if(result.rows.length+piece.rows.length>650||result.flags.length+piece.flags.length>400)
          throw Error('Превышен объём демо. Разделите комплект на части.');
        if(candidate.interrupted||table.interrupted)result.interrupted.push(n);
        result.pages.push({page:n,first:result.rows.length+5,count:piece.rows.length,cells:piece.populated,flags:piece.flags.length});
        result.rows.push(...piece.rows);result.flags.push(...piece.flags);result.populated+=piece.populated;
      } finally {canvas.width=canvas.height=0;page.cleanup();}
    }
    signal?.throwIfAborted();
    if(!result.rows.length)throw Error('Не найдена подходящая таблица. Нужен горизонтальный лист ОВ с сеткой из девяти столбцов и чертёжным шрифтом образца.');
    return result;
  } finally{
    signal?.removeEventListener('abort',cancel);
    await loading.destroy();
  }
}
