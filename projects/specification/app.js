import {columns,scan} from './reader.js';
import {makeBook} from './export.js';

const $=id=>document.getElementById(id);
let data=null,selected=0,controller=null;
const buttons=new Map();
function add(parent,tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  parent.append(node);
  return node;
}
function reset(){
  data=null;
  buttons.clear();
  $('result').hidden=$('status').hidden=true;
  $('crop').removeAttribute('src');
  $('exportStatus').textContent='';
  for(const key of ['location','position','value','why','source','message','pages','skipped']) $(key).textContent='';
  document.querySelector('tbody').replaceChildren();
  $('file').value='';
}
function busy(state){
  for(const id of ['sample','pick','download','clear'])$(id).disabled=state;
}
function select(i,scroll){
  const list=data.flags;
  buttons.get(list[selected]?.address)?.removeAttribute('aria-current');
  selected=(i+list.length)%list.length;
  const item=list[selected];
  $('counter').textContent=(selected+1)+' из '+list.length;
  $('location').textContent='PDF · стр. '+item.page+' · строка '+item.line;
  $('position').textContent='Excel · '+item.address;
  $('crop').src=item.image.url;
  $('crop').style.width=Math.min(500,item.image.w*1.6)+'px';
  $('value').textContent=item.value;
  $('why').textContent=item.reason;
  const target=buttons.get(item.address);
  target.setAttribute('aria-current','true');
  if(scroll){
    const viewport=document.querySelector('.viewport');
    const box=viewport.getBoundingClientRect(),cell=target.getBoundingClientRect();
    viewport.scrollTop+=cell.top-box.top-125;
    viewport.scrollLeft+=cell.left-box.left-70;
  }
}
function render(name){
  $('source').textContent=name;
  $('result').hidden=false;
  $('numbers').replaceChildren();
  for(const [n,label] of [[data.pages.length+' / '+data.total,'страниц с таблицей'],[data.rows.length,'строк, включая пустые'],
    [data.populated,'заполненных ячеек'],[data.flags.length,'ячеек для сверки']]){
    const stat=add($('numbers'),'div','');
    add(stat,'strong',n);
    stat.append(label);
  }
  $('pages').textContent='Страницы PDF со спецификацией — '+data.pages.map(p=>p.page).join(', ')+'.';
  const notices=[];
  if(data.skipped.length)notices.push('Пропущены возможные таблицы на страницах '+data.skipped.join(', ')+'. Сверьте их вручную.');
  if(data.interrupted.length)notices.push('Разрыв сетки на страницах '+data.interrupted.join(', ')+'. Проверьте границы и полноту строк.');
  $('skipped').hidden=!notices.length;
  $('skipped').textContent=notices.join(' ');
  const tbody=document.querySelector('tbody');
  const indices=new Map(data.flags.map((f,i)=>[f.address,i]));
  for(const [i,row] of data.rows.entries()){
    const tr=add(tbody,'tr','');
    if(row.section)tr.className='section';
    add(tr,'th',i+5).scope='row';
    row.values.forEach((v,j)=>{
      const address=String.fromCharCode(65+j)+(i+5);
      const cell=add(tr,'td','');
      if(!indices.has(address)){cell.textContent=v??'';return;}
      cell.className='flag';
      const button=add(cell,'button',v);
      buttons.set(address,button);
      button.setAttribute('aria-label','Проверить '+address+' · '+v);
      button.onclick=()=>{
        select(indices.get(address),false);
        $('check').scrollIntoView({block:'nearest'});
      };
    });
  }
  $('check').hidden=!data.flags.length;
  const viewport=document.querySelector('.viewport');
  viewport.scrollLeft=viewport.scrollTop=0;
  selected=0;
  if(data.flags.length)select(0,false);
  $('heading').focus({preventScroll:true});
  $('result').scrollIntoView({block:'start'});
}
async function start(file){
  if(controller || $('pick').disabled)return;
  reset();
  busy(true);
  controller=new AbortController();
  const {signal}=controller;
  $('status').hidden=$('cancel').hidden=$('progress').hidden=false;
  $('message').textContent='Открываю PDF…';
  $('progress').value=0;
  $('status').scrollIntoView({block:'nearest'});
  try{
    if(file&&file.size>16*1024*1024)throw Error('Файл больше 16 МБ. Разделите комплект на части.');
    const input=file||await fetch('./example.pdf',{signal});
    if(!file&&!input.ok)throw Error('Не удалось открыть пример. Обновите страницу и повторите попытку.');
    const buffer=await input.arrayBuffer();
    signal.throwIfAborted();
    if(!new TextDecoder().decode(buffer.slice(0,1024)).includes('%PDF-'))throw Error('Выберите файл в формате PDF.');
    const result=await scan(new Uint8Array(buffer),(page,total,count)=>{
      $('message').textContent='Страница '+page+' из '+total+' · найдено таблиц '+count;
      $('progress').max=total;
      $('progress').value=page;
    },signal);
    signal.throwIfAborted();
    data=result;
    $('status').hidden=true;
    render(file?.name||'Учебный комплект · ОВ');
  }catch(e){
    $('cancel').hidden=$('progress').hidden=true;
    $('message').textContent=signal.aborted?'Разбор остановлен.':e.name==='PasswordException'?
      'Файл защищён паролем. Откройте копию без пароля.':/^[А-ЯЁ]/.test(e.message)?e.message:
      'Не удалось прочитать PDF. Проверьте файл или откройте учебный пример в актуальном Chrome или Edge.';
  }finally{controller=null;busy(false);}
}
const tr=add(document.querySelector('thead'),'tr','');
for(const text of ['№',...columns])add(tr,'th',text).scope='col';
$('sample').onclick=()=>start(null);
$('pick').onclick=()=>$('file').click();
$('file').onchange=()=>{
  const file=$('file').files[0];
  if(file)start(file);
};
$('back').onclick=()=>select(selected-1,true);
$('next').onclick=()=>select(selected+1,true);
$('cancel').onclick=()=>controller?.abort();
$('clear').onclick=()=>{reset();$('sample').focus();};
$('download').onclick=async()=>{
  busy(true);
  $('exportStatus').textContent='Собираю Excel с фрагментами…';
  try{
    const bytes=await makeBook(data);
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=document.createElement('a');
    a.href=url;
    a.download='ОВ-СО.xlsx';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    $('exportStatus').textContent='Excel готов. Если загрузка не началась, проверьте настройки браузера.';
  }catch{
    $('exportStatus').textContent='Не удалось создать Excel. Проверьте соединение для загрузки библиотеки и повторите попытку.';
  }finally{busy(false);}
};
