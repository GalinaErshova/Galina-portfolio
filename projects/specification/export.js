import {columns} from './reader.js';

const green='FF2F5543', ink='FF252D27', amber='FFFFE2A0', pale='FFE5EEE7';
function format(row,height,bg,bold=false) {
  row.height=height;
  row.eachCell({includeEmpty:true},cell=>{
    cell.font={name:'Calibri',size:11,bold,color:{argb:bg===green?'FFFFFFFF':ink}};
    cell.alignment={vertical:'middle',wrapText:true};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:bg}};
    cell.border={bottom:{style:'thin',color:{argb:'FFDAE0D9'}}};
  });
}
function heading(sheet,count,title,note){
  sheet.mergeCells(1,1,1,count);
  sheet.getCell('A1').value=title;
  format(sheet.getRow(1),32,green,true);
  sheet.mergeCells(2,1,2,count);
  sheet.getCell('A2').value=note;
  format(sheet.getRow(2),32,pale);
  sheet.getRow(3).height=6;
}
function sheet(book,name,widths){
  const s=book.addWorksheet(name,{views:[{state:'frozen',ySplit:4,showGridLines:false}],
    pageSetup:{orientation:'landscape',paperSize:8,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:4'}});
  widths.forEach((v,i)=>s.getColumn(i+1).width=v);
  return s;
}
export async function makeBook(data){
  if(!window.ExcelJS) await import('./vendor/excel.js');
  const book=new window.ExcelJS.Workbook();
  const widths=[12,66,34,21,25,12,12,13,22];
  const so=sheet(book,'СО',widths);
  const review=sheet(book,'Проверка',[13,11,11,27,42,52]);
  heading(so,9,'Спецификация оборудования, изделий и материалов   /   ОВ',
    data.rows.length+' строк. Жёлтым отмечены ячейки для сверки. См. лист «Проверка».'+
    (data.skipped.length?' Внимание! Пропущены страницы '+data.skipped.join(', ')+'.':'')+
    (data.interrupted.length?' Разрыв сетки на страницах '+data.interrupted.join(', ')+'. Проверьте полноту строк.':''));
  so.getRow(4).values=columns;
  format(so.getRow(4),56,green,true);
  for(const [i,row] of data.rows.entries()){
    const line=so.getRow(i+5);
    // Keep source strings (including leading zeros, decimal commas and line breaks).
    line.values=row.values;
    const lines=Math.max(1,...row.values.map((v,j)=>v?v.split('\n').reduce((n,s)=>n+Math.ceil(s.length/(widths[j]*.82)),0):0));
    format(line,Math.min(400,9+16*lines),row.section?pale:i%2?'FFF5F7F5':'FFFFFFFF',row.section);
  }
  heading(review,6,'Проверка   /   '+data.flags.length+' ячеек',
    'Сверьте значение с фрагментом PDF. Адрес в первом столбце ведёт к ячейке на листе «СО». Ниже приведён список найденных страниц.');
  review.getRow(4).values=['Ячейка','Стр. PDF','Строка','Распознано','Фрагмент PDF','Что проверить'];
  format(review.getRow(4),32,green,true);
  data.flags.forEach(({address,page,line,value,image,reason},i)=>{
    const original=so.getCell(address);
    original.fill={type:'pattern',pattern:'solid',fgColor:{argb:amber}};
    original.note='Страница '+page+', строка '+line+'. '+reason;
    const r=review.getRow(i+5);
    r.values=[{text:address,hyperlink:"#'СО'!"+address},page,line,value,'',reason];
    format(r,94,i%2?'FFF5F7F5':'FFFFFFFF');
    r.getCell(1).font={name:'Calibri',size:12,bold:true,underline:true,color:{argb:green}};
    const id=book.addImage({base64:image.url,extension:'png'});
    const scale=Math.min(1.6,256/image.w,102/image.h);
    review.addImage(id,{tl:{col:4.03,row:4.04+i},
      ext:{width:Math.round(image.w*scale),height:Math.round(image.h*scale)},editAs:'oneCell'});
  });
  const start=data.flags.length+6;
  review.getRow(start).values=['Стр. PDF','Строк','Ячеек','Строки листа «СО»','Ячеек для сверки','Статус'];
  format(review.getRow(start),32,green,true);
  for(const p of data.pages){
    const risk=data.interrupted.includes(p.page);
    format(review.addRow([p.page,p.count,p.cells,p.first+'–'+(p.first+p.count-1),p.flags,
      risk?'Разрыв сетки. Проверьте границы и полноту строк.':'Извлечено']),risk?42:24,risk?amber:pale);
  }
  for(const n of data.skipped)format(review.addRow([n,null,null,null,null,'Пропуск. Проверьте страницу вручную.']),32,amber);
  return book.xlsx.writeBuffer();
}
