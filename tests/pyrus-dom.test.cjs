const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const code=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
test('table opener rebinds the input replaced during focus and uses mouse-down buttons',async()=>{
 const w=page(tableFixture(['Выбор'],[['']]));const cell=w.document.querySelector('td');cell.innerHTML='<input class="cellField__focusTarget"><input class="cellRadioButton__input">';
 let opened=0;const old=cell.querySelector('.cellRadioButton__input');
 old.onfocus=()=>{const fresh=old.cloneNode();old.replaceWith(fresh);fresh.onclick=()=>{opened++;w.document.body.insertAdjacentHTML('beforeend','<div class="cellRadioButton__popuper"><button class="dropdownList__control"><span class="dropdownList__itemText">Вариант</span></button></div>');w.document.querySelector('.dropdownList__itemText').onclick=()=>{fresh.value='Вариант';};};};
 let down=false;old.onmousedown=e=>{down=e.buttons===1;};
 const [source]=w.pyrusTransfer.capture();source.value.rows=[['Вариант']];const [result]=await w.pyrusTransfer.apply([source],[source.key],true);
 assert.equal(result.status,'dispatched');assert.equal(opened,1);assert.equal(down,true);w.close();
});
test('recorded table dropdown markup selects the exact text span without ARIA roles',async()=>{
 const w=page(tableFixture(['Протокол'],[['']]));w.document.querySelector('td').innerHTML='<input class="cellRadioButton__input">';
 const input=w.document.querySelector('td input');let clicks=0;
 input.onclick=()=>{w.document.body.insertAdjacentHTML('beforeend','<div class="cellRadioButton__popuper"><ul class="dropdownList cellRadioButton__dropdownList"><li class="dropdownList__item"><button class="baseButton dropdownList__control"><span class="dropdownList__itemColumn"><span class="dropdownList__itemTextContainer"><span class="dropdownList__itemText"><span class="dropdownList__itemTextContent">TCP</span></span></span></span></button></li></ul></div>');w.document.querySelector('.dropdownList__itemTextContent').onclick=()=>{clicks++;input.value='TCP';};};
 const [source]=w.pyrusTransfer.capture();source.value.rows=[['TCP']];
 const [result]=await w.pyrusTransfer.apply([source],[source.key],true);assert.equal(result.status,'dispatched');assert.equal(clicks,1);w.close();
});
test('table picker failure keeps its precise reason and does not stop later fields',async()=>{
 const w=page(tableFixture(['Выбор'],[['']])+row('После','<input>'));w.document.querySelector('td').innerHTML='<input class="cellRadioButton__input">';
 const source=w.pyrusTransfer.capture();source[0].value.rows=[['Нет варианта']];source[1].value='Продолжить';
 const result=await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);
 assert.equal(result[0].reason,'choice-option-not-found');assert.equal(result[1].status,'dispatched');w.close();
});
test('target rows are materialized before deciding to add a row',async()=>{
 const w=page(tableFixture(['A']));const root=w.document.querySelector('.viewTableFieldNew');let added=0;
 root.scrollIntoView=()=>{root.querySelector('tbody').innerHTML='<tr class="viewTableRow"><td class="formCell"><div class="cellString__content" contenteditable="true"></div></td></tr>';};
 root.querySelector('.addRowButton').onclick=()=>added++;
 const [source]=w.pyrusTransfer.capture();source.value.rows=[['Текст']];
 const [result]=await w.pyrusTransfer.apply([source],[source.key],true);
 assert.equal(result.status,'dispatched');assert.equal(added,0);w.close();
});
test('table dropdown opens on pointerdown without typing into display input',async()=>{
 const w=page(tableFixture(['Выбор'],[['']]));w.document.querySelector('td').innerHTML='<input class="cellRadioButton__input">';
 const input=w.document.querySelector('td input');let writes=0,chosen=0;
 input.addEventListener('input',()=>writes++);
 input.addEventListener('pointerdown',()=>{if(w.document.querySelector('.cellRadioButton__popuper'))return;w.document.body.insertAdjacentHTML('beforeend','<div class="cellRadioButton__popuper"><div role="option">Вариант</div></div>');w.document.querySelector('[role=option]').onclick=()=>{input.value='Вариант';chosen++;};});
 const [source]=w.pyrusTransfer.capture();source.value.rows=[['Вариант']];
 const [result]=await w.pyrusTransfer.apply([source],[source.key],true);
 assert.equal(result.status,'dispatched');assert.equal(chosen,1);assert.equal(writes,0);w.close();
});
test('Pyrus data cells exclude an unmarked row-number cell and keep sticky data',async()=>{
 const w=page(tableFixture(['A','B'],[['Первое','Второе']]));
 const rowEl=w.document.querySelector('tbody tr');
 rowEl.children[0].classList.add('viewTableCell','formCell_sticky');rowEl.children[0].setAttribute('data-col-idx','0');
 rowEl.children[1].classList.add('viewTableCell');rowEl.children[1].setAttribute('data-col-idx','1');
 rowEl.insertAdjacentHTML('afterbegin','<td class="formCell">1</td>');
 const [source]=await w.pyrusTransfer.captureTables();assert.equal(source.value.columns.length,2);assert.deepEqual([...source.value.rows[0]],['Первое','Второе']);w.close();
});
test('unknown table autocomplete is not filled as arbitrary text',async()=>{
 const w=page(tableFixture(['A'],[['']])+row('После','<input>'));
 w.document.querySelector('td').innerHTML='<input aria-autocomplete="list">';
 const source=w.pyrusTransfer.capture();source[0].value.rows=[['Значение']];source[1].value='Продолжение';
 const result=await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);
 assert.equal(result[0].reason,'table-editor-unsupported');assert.equal(w.document.querySelector('td input').value,'');assert.equal(result[1].status,'dispatched');w.close();
});
test('table identity ignores source row counters and surrounding title decorations',async()=>{
 const html=extra=>'<div class="viewTableFieldNew"><div class="formFieldBaseWrapper"><div class="formFieldBaseWrapper__titleWrapper"><button class="formFieldGroupTitle"><div class="viewTableFieldNew__title"><label><span class="formFieldTitle__textValue">Общая таблица</span><span>*</span></label><span>'+extra+'</span></div></button></div><table><thead><tr><th class="headerCell">Колонка</th></tr></thead><tbody><tr class="viewTableRow"><td class="formCell"><div class="cellString__content" contenteditable="true">значение</div></td></tr></tbody></table></div></div>';
 const src=page(html(' (2) Подсказка источника')),target=page(html(' Подсказка черновика'));
 const source=await src.pyrusTransfer.captureTables();assert.equal(source[0].label,'Общая таблица');
 assert.equal(target.pyrusTransfer.preview(source,true)[0].reason,'');src.close();target.close();
});
const tableFixture=(columns,rows=[])=>'<div class="viewTableFieldNew"><div class="formFieldBaseWrapper"><div class="viewTableFieldNew__title">Тестовая таблица</div><table><thead><tr>'+columns.map(c=>'<th class="headerCell">'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map(values=>'<tr class="viewTableRow">'+values.map(v=>'<td class="formCell"><div class="cellString__content" contenteditable="true">'+v+'</div></td>').join('')+'</tr>').join('')+'</tbody></table><button class="addRowButton">+</button></div></div>';

test('partly filled tables complete blank cells, map reordered columns and retain extra rows',async()=>{
 const w=page(tableFixture(['А','Б'],[['Сохранить',''],['','  '],['Лишняя строка','Оставить']])+row('После','<input>'));
 try{
  const source=w.pyrusTransfer.capture();source[0].value={columns:['Б','А'],rows:[['Б1','А1'],['Б2','А2']]};source[1].value='Готово';
  const before=JSON.stringify(source),writes=[];w.document.querySelectorAll('.cellString__content').forEach((el,i)=>el.addEventListener('input',()=>writes.push(i)));
  const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
  assert.deepEqual([...w.document.querySelectorAll('td')].map(el=>el.textContent),['Сохранить','Б1','А2','Б2','Лишняя строка','Оставить']);
  assert.deepEqual(writes.sort(),[1,2,3]);assert.equal(results[0].status,'partial');assert.equal(results[0].reason,'existing-values-preserved');assert.equal(results[1].status,'dispatched');assert.equal(JSON.stringify(source),before);
 }finally{w.close();}
});

test('blank cells in an existing row do not prevent adding and filling further source rows',async()=>{
 const w=page(tableFixture(['А','Б'],[['Оставить','']]));try{
  w.document.querySelector('.addRowButton').onclick=()=>w.document.querySelector('tbody').insertAdjacentHTML('beforeend','<tr><td><div class="cellString__content" contenteditable="true"></div></td><td><div class="cellString__content" contenteditable="true"></div></td></tr>');
  const [source]=w.pyrusTransfer.capture();source.value.rows=[['А1','Б1'],['А2','Б2']];
  const [result]=await w.pyrusTransfer.apply([source],[source.key],false);
  assert.equal(result.status,'partial');assert.deepEqual([...w.document.querySelectorAll('td')].map(el=>el.textContent),['Оставить','Б1','А2','Б2']);
 }finally{w.close();}
});

test('overwrite still replaces occupied cells and refuses deleting extra target rows',async()=>{
 for(const extra of [false,true]){
  const w=page(tableFixture(['А','Б'],[['Старое',''],...(extra?[['Лишнее','Оставить']]:[])]));try{
   const [source]=w.pyrusTransfer.capture();source.value.rows=[['Новое','Заполнить']];
   const [result]=await w.pyrusTransfer.apply([source],[source.key],true);
   assert.equal(result.status,extra?'error':'dispatched');
   if(extra){assert.equal(result.reason,'table-extra-target-rows');assert.equal(w.document.querySelector('td').textContent,'Старое');}
   else assert.deepEqual([...w.document.querySelectorAll('td')].map(el=>el.textContent),['Новое','Заполнить']);
  }finally{w.close();}
 }
});

test('partial form fills whitespace-only text and empty controls without touching populated fields',async()=>{
 const w=page(row('Сохранить','<input value="Введено">')+row('Пробелы','<input value="   ">')+row('Описание','<div class="multiLineInputContent" contenteditable="true">\n  </div>')+row('Пустое','<input>'));
 try{
  const source=w.pyrusTransfer.capture().map(f=>({...f,value:'Источник '+f.label})),before=JSON.stringify(source);
  const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
  assert.equal(w.document.querySelector('input').value,'Введено');assert.equal(results[0].status,'skipped');assert.ok(results.slice(1).every(result=>result.status==='dispatched'));
  assert.equal(w.document.querySelectorAll('input')[1].value,'Источник Пробелы');assert.equal(w.document.querySelector('.multiLineInputContent').textContent,'Источник Описание');assert.equal(w.document.querySelectorAll('input')[2].value,'Источник Пустое');assert.equal(JSON.stringify(source),before);
 }finally{w.close();}
});
test('table choice uses real option selection and confirms the cell',async()=>{
 const w=page(tableFixture(['Действие'],[['']])+'<div id="table-options" role="listbox"><div role="option">Добавить</div></div>');
 w.document.querySelector('td').innerHTML='<input class="cellRadioButton__input" aria-controls="table-options">';
 const input=w.document.querySelector('td input');let clicks=0;
 w.document.querySelector('[role=option]').onclick=()=>{clicks++;input.value='Добавить';};
 const [source]=w.pyrusTransfer.capture();source.value.rows=[['Добавить']];
 const [result]=await w.pyrusTransfer.apply([source],[source.key],true);
 assert.equal(result.status,'dispatched');assert.equal(clicks,1);w.close();
});
test('generic table maps reordered columns, adds rows and preserves later scalar fields',async()=>{
 const src=page(tableFixture(['Колонка Б','Колонка А'],[['Б1','А1'],['Б2','А2']])+row('После','<input value="Готово">'));
 const source=await src.pyrusTransfer.captureTables();assert.equal(source[0].kind,'pyrus-table');src.close();
 const w=page(tableFixture(['Колонка А','Колонка Б'])+row('После','<input>'));let added=0;
 w.document.querySelector('.addRowButton').onclick=()=>{added++;w.document.querySelector('tbody').insertAdjacentHTML('beforeend','<tr class="viewTableRow"><td class="formCell"><div class="cellString__content" contenteditable="true"></div></td><td class="formCell"><div class="cellString__content" contenteditable="true"></div></td></tr>');};
 const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
 assert.ok(results.every(r=>r.status==='dispatched'),JSON.stringify(results));assert.equal(added,2);
 assert.deepEqual([...w.document.querySelectorAll('td')].map(el=>el.textContent),['А1','Б1','А2','Б2']);assert.equal(w.document.querySelector('input').value,'Готово');w.close();
});
test('table failure never blocks subsequent scalar fields',async()=>{
 const src=page(tableFixture(['A'],[['Запись']])+row('После','<input value="Готово">'));const source=await src.pyrusTransfer.captureTables();src.close();
 const w=page(tableFixture(['Другая колонка'])+row('После','<input>'));
 const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);
 assert.equal(results[0].reason,'table-columns-missing');assert.equal(results[1].status,'dispatched');assert.equal(w.document.querySelector('input').value,'Готово');w.close();
});
test('capture materializes a source table without clicks and restores scroll position',async()=>{
 const w=page(tableFixture(['A']));const root=w.document.querySelector('.viewTableFieldNew');let clicked=0;
 root.onclick=()=>clicked++;Object.defineProperty(w.document,'scrollingElement',{value:w.document.documentElement});w.document.documentElement.scrollTop=0;
 root.scrollIntoView=()=>{w.document.documentElement.scrollTop=300;root.querySelector('tbody').innerHTML='<tr class="viewTableRow"><td class="formCell">Исходная строка</td></tr>';};
 const [source]=await w.pyrusTransfer.captureTables();assert.equal(source.value.rows[0][0],'Исходная строка');assert.equal(clicked,0);assert.equal(w.document.documentElement.scrollTop,0);w.close();
});

test('capture waits for delayed source rows instead of saving an empty table',async()=>{
 const w=page(tableFixture(['A'])),root=w.document.querySelector('.viewTableFieldNew');
 const header=root.querySelector('thead').innerHTML;root.querySelector('thead').replaceChildren();
 const timer=w.setTimeout.bind(w);let scrolled=false,waits=0,clicks=0;
 root.scrollIntoView=()=>{scrolled=true;};root.onclick=()=>clicks++;
 w.setTimeout=(fn,ms)=>timer(()=>{
  if(scrolled&&++waits===3){root.querySelector('thead').innerHTML=header;root.querySelector('tbody').innerHTML='<tr class="viewTableRow"><td class="formCell">Отложенная строка</td></tr>';}
  fn();
 },ms);
 try{
  const [source]=await w.pyrusTransfer.captureTables();
  assert.deepEqual([...source.value.rows[0]||[]],['Отложенная строка']);assert.equal(source.unsupported,false);assert.equal(clicks,0);
 }finally{w.close();}
});

test('target table is materialized before unsupported and overwrite checks',async()=>{
 const src=page(tableFixture(['A'],[['Новое значение']]));
 const source=await src.pyrusTransfer.captureTables();src.close();
 for(const existing of ['', 'Существующее значение']){
  const w=page(tableFixture(['A'],[[existing]])),root=w.document.querySelector('.viewTableFieldNew');
  const header=root.querySelector('thead').innerHTML,body=root.querySelector('tbody').innerHTML;
  root.querySelector('thead').replaceChildren();root.querySelector('tbody').replaceChildren();
  root.scrollIntoView=()=>{root.querySelector('thead').innerHTML=header;root.querySelector('tbody').innerHTML=body;};
  try{
   const [preview]=w.pyrusTransfer.preview(source,false);assert.equal(preview.deferred,true);
   const [result]=await w.pyrusTransfer.apply(source,[source[0].key],false);
   assert.equal(result.status,existing?'partial':'dispatched',JSON.stringify(result));
   assert.equal(w.document.querySelector('.cellString__content')?.textContent,existing||'Новое значение');
   if(existing)assert.equal(result.reason,'existing-values-preserved');
  }finally{w.close();}
 }
});

test('empty source capture finishes without adding rows',{timeout:1000},async()=>{
 const w=page(tableFixture(['A']));let clicks=0;
 w.document.querySelector('.addRowButton').onclick=()=>clicks++;
 try{
  const [source]=await w.pyrusTransfer.captureTables();
  assert.equal(source.value.rows.length,0);assert.equal(clicks,0);
 }finally{w.close();}
});

test('later tables wait for rendering independently of earlier populated tables',async()=>{
 const first=tableFixture(['A'],[['Первая']]).replace('Тестовая таблица','Первая таблица');
 const second=tableFixture(['A']).replace('Тестовая таблица','Вторая таблица');
 const w=page(first+second),root=w.document.querySelectorAll('.viewTableFieldNew')[1],timer=w.setTimeout.bind(w);
 let scrolled=false,waits=0;root.scrollIntoView=()=>{scrolled=true;};
 w.setTimeout=(fn,ms)=>timer(()=>{
  if(scrolled&&++waits===3)root.querySelector('tbody').innerHTML='<tr class="viewTableRow"><td class="formCell">Вторая</td></tr>';
  fn();
 },ms);
 try{
  const source=await w.pyrusTransfer.captureTables();
  assert.equal(source.length,2);assert.equal(source[0].value.rows[0][0],'Первая');assert.equal(source[1].value.rows[0][0],'Вторая');
 }finally{w.close();}
});

test('table preparation failure does not block later fields or expose error details',async()=>{
 const w=page(tableFixture(['A'],[['']])+row('После','<input>'));
 const source=w.pyrusTransfer.capture();source[0].value.rows=[['Текст']];source[1].value='Продолжить';
 w.document.querySelector('.viewTableFieldNew').scrollIntoView=()=>{throw Error('PRIVATE_RENDER_DETAILS');};
 try{
  const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
  assert.equal(results[0].reason,'table-prepare-failed');assert.equal(results[1].status,'dispatched');
  assert.equal(w.document.querySelector('input').value,'Продолжить');assert.ok(!JSON.stringify(results).includes('PRIVATE_RENDER_DETAILS'));
 }finally{w.close();}
});

test('scalar writes do not reread unrelated tables for every field',async()=>{
 async function transfer(count){
  const w=page(Array.from({length:count},(_,i)=>row('Поле '+i,'<input>')).join('')+tableFixture(['A'],[['Сохранить таблицу']]));
  try{
   const source=w.pyrusTransfer.capture().map(f=>({...f,value:f.kind==='pyrus-table'?f.value:'Новое'}));
   const keys=source.filter(f=>f.kind!=='pyrus-table').map(f=>f.key),read=w.pyrusTables.data;let reads=0;
   w.pyrusTables.data=(...args)=>{reads++;return read(...args);};
   const results=await w.pyrusTransfer.apply(source,keys,false);
   assert.ok(results.every(r=>r.status==='dispatched'),JSON.stringify(results));
   assert.equal(w.document.querySelector('.cellString__content').textContent,'Сохранить таблицу');
   return reads;
  }finally{w.close();}
 }
 const small=await transfer(2),large=await transfer(12);
 assert.ok(large<=small+2,`Unrelated table reads grew with scalar fields: ${small} -> ${large}`);
});

test('selected fields still share ambiguity checks with unselected source fields',async()=>{
 const w=page(row('Имя','<input>'));
 const source=['A','B'].map(group=>({key:'label:'+group+' / Имя:text',label:'Имя',groups:[group],kind:'text',value:group}));
 try{
  const [result]=await w.pyrusTransfer.apply(source,[source[0].key],true);
  assert.equal(result.status,'skipped');assert.match(result.reason,/Неоднозначное/);assert.equal(w.document.querySelector('input').value,'');
 }finally{w.close();}
});

test('matching is refreshed after an asynchronous remount and protects the new editor value',async()=>{
 for(const existing of ['', 'Защищённое значение']){
  const w=page(row('Первое','<input>')+row('Второе','<input>'));
  const source=w.pyrusTransfer.capture().map((f,i)=>({...f,value:i?'Второе значение':'Первое значение'}));
  const [first,old]=w.document.querySelectorAll('input');let fresh;
  first.onchange=()=>w.setTimeout(()=>{fresh=old.cloneNode();fresh.value=existing;old.replaceWith(fresh);},100);
  try{
   const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
   assert.equal(results[0].status,'dispatched');assert.equal(results[1].status,existing?'skipped':'dispatched');
   assert.equal(fresh.value,existing||'Второе значение');assert.equal(old.value,'');assert.equal(old.isConnected,false);
  }finally{w.close();}
 }
});

test('omitted controllers are checked again after each preceding selected write',async()=>{
 const w=page(row('Первое','<input>')+row('Управляющее','<input role="combobox" value="Совпадает">')+row('Второе','<input>'));
 const source=w.pyrusTransfer.capture().map(f=>({...f,value:f.kind==='pyrus-choice'?f.value:'Новое'}));
 const [first,controller,last]=w.document.querySelectorAll('input');first.onchange=()=>{controller.value='Изменилось';};
 try{
  const results=await w.pyrusTransfer.apply(source,[source[0].key,source[2].key],false);
  assert.equal(results[0].status,'dispatched');assert.equal(results[1].reason,'unselected-controller');
  assert.equal(results[1].controllerIndex,1);assert.equal(results[1].sourceIndex,2);assert.equal(last.value,'');
 }finally{w.close();}
});


test('live row lookup ignores hidden rows when writing and verifying a table',async()=>{
 const w=page(tableFixture(['A','B'],[['',''],['','']]));
 const hidden=w.document.querySelector('tbody tr').cloneNode(true);hidden.style.display='none';
 hidden.querySelectorAll('.cellString__content').forEach(el=>el.textContent='Не изменять');w.document.querySelector('tbody').prepend(hidden);
 const source=w.pyrusTransfer.capture();source[0].value.rows=[['А1','Б1'],['А2','Б2']];
 try{
  const [result]=await w.pyrusTransfer.apply(source,[source[0].key],false);
  assert.equal(result.status,'dispatched');assert.deepEqual([...hidden.querySelectorAll('.cellString__content')].map(el=>el.textContent),['Не изменять','Не изменять']);
  assert.deepEqual(JSON.parse(JSON.stringify(w.pyrusTransfer.capture()[0].value.rows)),[['А1','Б1'],['А2','Б2']]);
 }finally{w.close();}
});
test('new picker is distinguished from a stale portal and dismissed after selection',async()=>{
 const w=page(row('Выбор','<input role="combobox">')+'<div class="inputCompletion__popup" id="stale"><div role="option">Нужное</div></div>');
 const input=w.document.querySelector('input');let staleClicks=0,escapes=0;
 w.document.querySelector('#stale [role=option]').onclick=()=>staleClicks++;
 input.onclick=()=>{if(w.document.getElementById('fresh'))return;w.document.body.insertAdjacentHTML('beforeend','<div class="inputCompletion__popup" id="fresh"><div role="option">Нужное</div></div>');w.document.querySelector('#fresh [role=option]').onclick=()=>{input.value='Нужное';};};
 input.onkeydown=e=>{if(e.key==='Escape'){escapes++;w.document.getElementById('fresh').style.display='none';}};
 const source=[{key:'choice',label:'Выбор',kind:'pyrus-choice',value:'Нужное'}];
 const [result]=await w.pyrusTransfer.apply(source,['choice'],true);
 assert.equal(result.status,'dispatched');assert.equal(staleClicks,0);assert.equal(escapes,1);w.close();
});
test('copies multi-choice tokens individually and continues to dependent fields',async()=>{
 const token=v=>'<span class="multiInputToken"><span class="token__text">'+v+'</span><span class="token__cross">x</span></span>';
 const html=selected=>row('Методы','<div class="formFieldRadio__content"><div class="horizontalMultiInput">'+selected.map(token).join('')+'<input role="combobox" aria-controls="choices"></div></div>');
 const src=page(html(['POST','GET']));const captured=src.pyrusTransfer.capture();assert.equal(captured[0].kind,'pyrus-multi-choice');assert.deepEqual([...captured[0].value],['GET','POST']);src.close();
 const w=page(html([])+'<div id="choices" role="listbox"><div role="option">GET</div><div role="option">POST</div></div>');
 const container=w.document.querySelector('.horizontalMultiInput'),input=container.querySelector('input');let clicks=0;
 w.document.querySelectorAll('[role=option]').forEach(option=>option.onclick=()=>{clicks++;container.insertAdjacentHTML('afterbegin',token(option.textContent));input.value='';if(clicks===2)w.document.body.insertAdjacentHTML('beforeend',row('Причина','<input>'));});
 const source=[...captured,{key:'reason',label:'Причина',kind:'text',value:'Тест'}];
 const result=await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);
 assert.ok(result.every(r=>r.status==='dispatched'),JSON.stringify(result));assert.equal(clicks,2);
 await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);assert.equal(clicks,2);w.close();
});
test('multi-choice does not silently delete extra selections or match a scalar picker',()=>{
 const w=page(row('Методы','<div class="formFieldRadio__content"><div class="horizontalMultiInput"><span class="multiInputToken"><span class="token__text">DELETE</span></span><input role="combobox"></div></div>'));
 const source=[{key:'methods',label:'Методы',kind:'pyrus-multi-choice',value:['GET']}];
 assert.match(w.pyrusTransfer.preview(source,true)[0].reason,/лишние/);
 source[0].kind='pyrus-choice';source[0].value='GET';assert.equal(w.pyrusTransfer.preview(source,true)[0].deferred,true);w.close();
});
test('missing catalog does not block information system or its dependent field',async()=>{
 const w=page(row('Информационная система','<div class="formFieldCatalog__content"><input role="combobox" aria-owns="systems"></div>')+'<table id="systems"><tbody><tr><td>Система А</td></tr></tbody></table>');
 const input=w.document.querySelector('input');
 w.document.querySelector('td').onclick=()=>{input.value='Система А';w.document.getElementById('systems').style.display='none';w.document.body.insertAdjacentHTML('beforeend',row('Причина','<input>'));};
 const source=[{key:'absent',label:'Отсутствующий справочник',kind:'pyrus-catalog',value:'Запись'},{key:'system',label:'Информационная система',kind:'pyrus-catalog',value:'Система А'},{key:'dependent',label:'Причина',kind:'text',value:'Нужен доступ'}];
 const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);
 assert.equal(results[0].reason,'missing');assert.equal(results[0].status,'skipped');
 assert.equal(results[1].status,'dispatched');assert.equal(results[2].status,'dispatched');
 assert.equal(w.document.querySelectorAll('input')[1].value,'Нужен доступ');w.close();
});
test('unselected absent controller does not block available fields',async()=>{
 const w=page(row('Описание','<input>'));
 const source=[{key:'absent',label:'Нет в черновике',kind:'pyrus-catalog',value:'Запись'},{key:'text',label:'Описание',kind:'text',value:'Текст'}];
 const [result]=await w.pyrusTransfer.apply(source,['text'],false);
 assert.equal(result.status,'dispatched');assert.equal(w.document.querySelector('input').value,'Текст');w.close();
});
test('later omitted ambiguous catalog does not block an earlier employee',async()=>{
 const w=page(row('Сотрудник','<input role="combobox" aria-owns="people"><span class="personFieldAvatar"></span>')+row('Каталог','<div class="formFieldCatalog__content"><input role="combobox"></div>')+row('Каталог','<div class="formFieldCatalog__content"><input role="combobox"></div>')+row('Причина','<input>')+'<div id="people" role="listbox"><div role="option">Иван Тестовый</div></div>');
 const input=w.document.querySelector('input');w.document.querySelector('[role=option]').onclick=()=>{input.value='Иван Тестовый';w.document.getElementById('people').style.display='none';};
 const source=[{key:'person',label:'Сотрудник',kind:'pyrus-person',value:'Иван Тестовый'},{key:'catalog',label:'Каталог',kind:'pyrus-catalog',value:'Запись'},{key:'reason',label:'Причина',kind:'text',value:'Текст'}];
 const result=await w.pyrusTransfer.apply(source,['person','reason'],true);
 assert.equal(result[0].status,'dispatched');assert.equal(input.value,'Иван Тестовый');
 assert.equal(result[1].reason,'unselected-controller');assert.equal(result[1].controllerIndex,1);assert.equal(result[1].sourceIndex,2);w.close();
});
test('captures actual Pyrus group containers and opens only the selected field group',async()=>{
 const group=(name,content)=>'<div class="formFieldGroup"><div class="formFieldBaseWrapper"><button class="formFieldGroupTitle">'+name+'</button></div><div class="body">'+content+'</div></div>';
 const w=page(group('Нужная',row('Описание','<input value="пример">'))+group('Лишняя',row('Другое','<input>')));
 const source=w.pyrusTransfer.capture().slice(0,1);assert.deepEqual([...source[0].groups],['Нужная']);
 const titles=[...w.document.querySelectorAll('button')];titles.forEach(t=>t.onclick=()=>t.classList.add('formFieldGroupTitle_expanded'));
 await w.pyrusExpand.run({groupTitles:['Нужная','Лишняя'],fields:source});
 assert.ok(titles[0].classList.contains('formFieldGroupTitle_expanded'));assert.ok(!titles[1].classList.contains('formFieldGroupTitle_expanded'));w.close();
});
// Class names and nesting come from the user's structure report. Field text and behavior are synthetic.
const row=(title,content)=>`<div class="formField"><div class="formFieldBaseWrapper" data-test-id="form-field"><div class="formFieldBaseWrapper__content"><div class="formFieldBaseWrapper__titleWrapper">${title} *</div><div class="formFieldBaseWrapper__otherWrapper"><div class="formFieldBaseWrapper__inputWrapper"><div class="formFieldContent">${content}</div></div></div></div></div></div>`;
function page(html){
 const dom=new JSDOM(html,{runScripts:'outside-only',pretendToBeVisual:true,url:'https://pyrus.test/task/1'});const w=dom.window;
 w.HTMLElement.prototype.getClientRects=function(){for(let el=this;el;el=el.parentElement)if(el.style.display==='none')return [];return [{}];};
 const timer=w.setTimeout.bind(w);w.setTimeout=(fn,ms)=>timer(fn,Math.min(ms,3));
 w.eval(code('tables.js'));w.eval(code('expander.js'));w.eval(code('adapter.js'));return w;
}
test('Pyrus captures titled text, date and checkbox, excludes clipboard/search/comments',async()=>{
 const w=page(row('Описание','<div contenteditable="true" class="multiLineInputContent">Пример</div><div class="copyToClipboard"><textarea>ignore</textarea></div>')+row('Дата','<input class="formFieldDateInput__input" value="03.11.2026">')+row('Доступ','<div class="checkbox"><input class="checkbox__hiddenInput" type="checkbox" checked></div>')+'<input aria-label="Поиск" value="ignore"><div class="CommentSection"><div contenteditable="true">ignore</div></div>');
 const source=w.pyrusTransfer.capture();assert.equal(source.length,3);
 assert.equal(source[0].kind,'pyrus-text');assert.equal(source[0].label,'Описание');assert.equal(source[0].value,'Пример');
 const incoming=source.map(f=>({...f,value:f.kind==='checkbox'?false:f.kind==='pyrus-text'?'Новый текст':'04.11.2026'}));
 let changes=0;w.document.querySelector('[type=checkbox]').addEventListener('change',()=>changes++);
 const results=await w.pyrusTransfer.apply(incoming,incoming.map(f=>f.key),true);
 assert.equal(w.document.querySelector('.multiLineInputContent').textContent,'Новый текст');assert.equal(changes,1);
 assert.ok(results.every(r=>r.status==='dispatched'));w.close();
});
test('Pyrus opens groups but does not open comboboxes as sections',async()=>{
 const w=page('<div class="formField"><div class="formFieldBaseWrapper"><div class="formFieldGroupTitle">Раздел</div><div id="child" style="display:none">'+row('Текст','<div contenteditable="true" class="multiLineInputContent">abc</div>')+'</div></div></div>'+row('Каталог','<input role="combobox" aria-expanded="false" aria-controls="list"><div id="list" role="listbox"></div>'));
 const title=w.document.querySelector('.formFieldGroupTitle');title.onclick=()=>{title.classList.add('formFieldGroupTitle_expanded');w.document.getElementById('child').style.display='';};
 let comboClicks=0;w.document.querySelector('[role=combobox]').onclick=()=>comboClicks++;
 const report=await w.pyrusExpand.run();assert.equal(report.clicked,1);assert.ok(title.classList.contains('formFieldGroupTitle_expanded'));assert.equal(comboClicks,0);
 assert.ok(w.pyrusTransfer.capture().some(f=>f.key==='label:Раздел / Текст:pyrus-text'));w.close();
});
test('Pyrus fills exact single choice first, then reveals and fills dependent contenteditable',async()=>{
 const choice=row('Нужен доступ','<div class="formFieldRadio__content"><div class="formFieldInputCompletion"><input role="combobox" aria-owns="choices" class="formFieldInputCompletion__input"><span class="formFieldInputCompletion__dropdownIconWrapper"></span></div></div>');
 const w=page(choice+'<div id="conditional" style="display:none">'+row('Обоснование','<div contenteditable="true" class="multiLineInputContent"></div>')+'</div><ul id="choices" role="listbox" style="display:none"><li role="option">Да</li></ul>');
 const input=w.document.querySelector('[role=combobox]'),list=w.document.getElementById('choices');
 w.document.querySelector('.formFieldInputCompletion__dropdownIconWrapper').onclick=()=>list.style.display='';
 list.querySelector('li').onclick=()=>{input.value='Да';list.style.display='none';w.document.getElementById('conditional').style.display='';};
 const source=[{key:'label:Нужен доступ:pyrus-choice',label:'Нужен доступ',kind:'pyrus-choice',value:'Да'},{key:'label:Обоснование:pyrus-text',label:'Обоснование',kind:'pyrus-text',value:'Рабочая задача'}];
 assert.equal(w.pyrusTransfer.preview(source,false)[1].deferred,true);
 const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key).reverse(),false);
 assert.ok(results.every(r=>r.status==='dispatched'),JSON.stringify(results));
 assert.equal(w.document.querySelector('.multiLineInputContent').textContent,'Рабочая задача');w.close();
});
test('Pyrus ambiguous choices do not select an arbitrary option and restore input',async()=>{
 const w=page(row('Выбор','<div class="formFieldRadio__content"><div class="formFieldInputCompletion"><input role="combobox" aria-owns="choices" value="Старое"></div></div>')+'<ul id="choices"><li role="option">Да</li><li role="option">Да</li></ul>');
 let clicks=0;w.document.querySelectorAll('li').forEach(el=>el.onclick=()=>clicks++);
 const source=[{key:'label:Выбор:pyrus-choice',label:'Выбор',kind:'pyrus-choice',value:'Да'}];
 const [r]=await w.pyrusTransfer.apply(source,[source[0].key],true);
 assert.equal(r.reason,'choice-ambiguous');assert.equal(clicks,0);assert.equal(w.document.querySelector('input').value,'Старое');w.close();
});
test('single catalog selects the exact table row, then fills dependent content',async()=>{
 const w=page(row('Система','<div class="formFieldCatalog__content"><div class="formFieldCatalog__mainContent"><div class="formFieldInputCompletion"><input role="combobox" aria-owns="catalogRows"><span class="formFieldInputCompletion__dropdownIconWrapper"></span></div></div></div>')+'<div id="conditional" style="display:none">'+row('Обоснование','<div contenteditable="true" class="multiLineInputContent"></div>')+'</div><table id="catalogRows" style="display:none"><tbody><tr><td>Система А</td><td>Основной контур</td></tr></tbody></table>');
 const input=w.document.querySelector('input'),table=w.document.getElementById('catalogRows'),sequence=[];
 w.document.querySelector('.formFieldInputCompletion__dropdownIconWrapper').onclick=()=>table.style.display='';
 table.querySelector('tr').onclick=()=>{sequence.push('catalog-selected');input.value='Система А';table.style.display='none';w.document.getElementById('conditional').style.display='';};
 w.document.querySelector('.multiLineInputContent').addEventListener('input',()=>sequence.push('child-filled'));
 assert.equal(w.pyrusTransfer.capture()[0].kind,'pyrus-catalog');
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Система А'},{key:'label:Обоснование:pyrus-text',label:'Обоснование',kind:'pyrus-text',value:'Причина'}];
 const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
 assert.ok(results.every(r=>r.status==='dispatched'),JSON.stringify(results));assert.deepEqual(sequence,['catalog-selected','child-filled']);w.close();
});
test('ambiguous catalog blocks later writes and restores the original picker value',async()=>{
 const w=page(row('Система','<div class="formFieldCatalog__content"><input role="combobox" aria-owns="catalogRows" value="Старое"></div>')+row('Текст','<div contenteditable="true" class="multiLineInputContent">Не менять</div>')+'<table id="catalogRows"><tbody><tr><td>Система А</td><td>1</td></tr><tr><td>Система А</td><td>2</td></tr></tbody></table>');
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Система А'},{key:'label:Текст:pyrus-text',label:'Текст',kind:'pyrus-text',value:'SECRET_VALUE'}];
 const result=await w.pyrusTransfer.apply(source,source.map(f=>f.key),true);
 assert.equal(result[0].reason,'choice-ambiguous');assert.equal(result[1].status,'blocked');
 assert.equal(w.document.querySelector('.multiLineInputContent').textContent,'Не менять');
 assert.equal(w.document.querySelector('input').value,'Старое');w.close();
});
test('omitting a differing catalog does not silently fill dependent fields',async()=>{
 const w=page(row('Система','<div class="formFieldCatalog__content"><input role="combobox" value="Другая"></div>')+row('Текст','<div contenteditable="true" class="multiLineInputContent">Старое</div>'));
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Нужная'},{key:'label:Текст:pyrus-text',label:'Текст',kind:'pyrus-text',value:'Новое'}];
 const [result]=await w.pyrusTransfer.apply(source,[source[1].key],true);
 assert.equal(result.reason,'unselected-controller');assert.equal(w.document.querySelector('.multiLineInputContent').textContent,'Старое');w.close();
});
test('source titles restrict target expansion',async()=>{
 const w=page('<div class="formField"><div class="formFieldGroupTitle">Нужная</div><div class="formFieldGroupTitle">Лишняя</div></div>');
 const titles=[...w.document.querySelectorAll('.formFieldGroupTitle')];titles.forEach(t=>t.onclick=()=>t.classList.add('formFieldGroupTitle_expanded'));
 const report=await w.pyrusExpand.run({groupTitles:['Нужная']});assert.equal(report.clicked,1);assert.ok(titles[0].classList.contains('formFieldGroupTitle_expanded'));assert.ok(!titles[1].classList.contains('formFieldGroupTitle_expanded'));w.close();
});
test('draft sibling group with unknown contents stays closed for unrelated source titles',async()=>{
 const w=page('<div class="formView formView_newForm"><div class="formFieldGroup"><div class="formFieldBaseWrapper"><div class="formFieldBaseWrapper__content formFieldGroup__contentWrapper"><div class="formFieldBaseWrapper__titleWrapper"><button type="button" class="formFieldGroupTitle"><label class="formFieldTitle">Раздел черновика</label></button></div></div></div></div></div>');
 const title=w.document.querySelector('button');
 title.onclick=()=>{title.classList.add('formFieldGroupTitle_expanded');w.document.querySelector('.formView').insertAdjacentHTML('beforeend',row('Система','<div class="formFieldCatalog__content"><input role="combobox"></div>'));};
 const source=[{key:'source-catalog',label:'Система',kind:'pyrus-catalog',value:'Система А',groups:[]}];
 assert.equal(w.pyrusTransfer.preview(source,true)[0].deferred,true);
 const report=await w.pyrusExpand.run({groupTitles:['Иная секция','Другая секция']});
 assert.equal(report.clicked,0);assert.equal(report.remaining,0);assert.ok(!title.classList.contains('formFieldGroupTitle_expanded'));
 assert.equal(w.pyrusTransfer.preview(source,true)[0].deferred,true);
 await w.pyrusExpand.run({groupTitles:['Иная секция']});assert.equal(w.document.querySelectorAll('input').length,0);w.close();
});
test('popup capture reads source without expanding any sections',async()=>{
 const source=page(row('Открытое поле','<div contenteditable="true" class="multiLineInputContent">Текст</div>')+'<div class="formField"><div class="formFieldGroupTitle">Не открывать</div></div>');
 let clicks=0;source.document.querySelector('.formFieldGroupTitle').onclick=()=>clicks++;
 const ui=page(code('popup.html')),saved={};
 ui.chrome={runtime:{getManifest:()=>({version:'0.5.0'})},storage:{session:{async get(key){return typeof key==='string'?{[key]:saved[key]}:{...saved};},async set(value){Object.assign(saved,value);},async remove(key){delete saved[key];}}},tabs:{query:async()=>[{id:1,url:source.location.href}]},scripting:{executeScript:async opts=>{
   if(opts.files){opts.files.forEach(name=>source.eval(code(name)));return [];}
   return [{result:await source.eval('('+opts.func.toString()+')')(...opts.args)}];
 }}};
 await ui.eval(code('popup.js'));await ui.document.getElementById('capture').onclick();
 assert.equal(clicks,0);assert.equal(saved.snapshot.fields.length,1);
 assert.ok(!source.document.querySelector('.formFieldGroupTitle').classList.contains('formFieldGroupTitle_expanded'));source.close();ui.close();
});
test('recorded Pyrus portal without ARIA linkage selects formatted catalog value by cell pointer events',async()=>{
 const w=page(row('Система','<div class="formFieldCatalog__content"><div class="formFieldInputCompletion"><input role="combobox" aria-owns="missing-owned-node"><span class="formFieldInputCompletion__dropdownIconWrapper"></span></div></div>')+row('Текст','<div contenteditable="true" class="multiLineInputContent"></div>')+'<div class="inputCompletion__popup" style="display:none"><div class="inputCompletion__popupContent"><table><tbody><tr class="completionTableMenuItem"><td>Сервис [А]</td><td>prod</td></tr></tbody></table></div></div>');
 const input=w.document.querySelector('input'),popup=w.document.querySelector('.inputCompletion__popup'),events=[];
 w.document.querySelector('.formFieldInputCompletion__dropdownIconWrapper').onclick=()=>{popup.style.display='';input.setAttribute('aria-expanded','true');};
 const cell=popup.querySelector('td');cell.onpointerdown=()=>events.push('pointerdown');cell.onmousedown=()=>events.push('mousedown');
 cell.onclick=()=>{events.push('click');input.value='Сервис [А], prod';input.setAttribute('aria-expanded','false');popup.style.display='none';};
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Сервис [А], prod'},{key:'label:Текст:pyrus-text',label:'Текст',kind:'pyrus-text',value:'Следующее поле'}];
 const result=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
 assert.ok(result.every(r=>r.status==='dispatched'),JSON.stringify(result));assert.deepEqual(events,['pointerdown','mousedown','click']);w.close();
});
test('Pyrus catalog fallback query keeps exact matching against original full value',async()=>{
 const w=page(row('Система','<div class="formFieldCatalog__content"><input role="combobox" aria-owns="missing"></div>')+'<div class="inputCompletion__popup"><table><tbody></tbody></table></div>');
 const input=w.document.querySelector('input'),body=w.document.querySelector('tbody');
 input.addEventListener('input',()=>{
   if(input.value==='Сервис'){body.innerHTML='<tr class="completionTableMenuItem"><td>Сервис</td><td>prod</td></tr>';body.querySelector('td').onclick=()=>{input.value='Сервис, prod';w.document.querySelector('.inputCompletion__popup').style.display='none';};}
 });
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Сервис, prod'}];
 const [result]=await w.pyrusTransfer.apply(source,[source[0].key],false);assert.equal(result.status,'dispatched');w.close();
});
test('Pyrus portal does not accept a row with extra or differing words',async()=>{
 const w=page(row('Система','<div class="formFieldCatalog__content"><input role="combobox"></div>')+'<div class="inputCompletion__popup"><table><tbody><tr class="completionTableMenuItem"><td>Сервис</td><td>prod EXTRA</td></tr></tbody></table></div>');
 let selected=0;w.document.querySelector('td').onclick=()=>selected++;
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Сервис, prod'}];
 const [result]=await w.pyrusTransfer.apply(source,[source[0].key],false);assert.equal(result.reason,'choice-option-not-found');assert.equal(selected,0);w.close();
});
test('unique label bridges different group paths and generic draft pickers: person then catalog then text',async()=>{
 const w=page(row('Сотрудник','<div class="formFieldInputCompletion"><input role="combobox" aria-owns="people"></div>')+'<div id="catalogField" style="display:none">'+row('Система','<div class="formFieldInputCompletion"><input role="combobox" aria-owns="catalog"></div>')+'</div><div id="dependent" style="display:none">'+row('Причина','<div contenteditable="true" class="multiLineInputContent"></div>')+'</div><div id="people" role="listbox"><div role="option" class="completionMenuItem"><span class="completionMenuItem__name">Тестовый сотрудник</span><span>добавочный статус</span></div></div><table id="catalog"><tbody><tr class="completionTableMenuItem"><td>Система А</td></tr></tbody></table>');
 const inputs=w.document.querySelectorAll('input'),order=[];
 w.document.querySelector('#people .completionMenuItem__name').onclick=()=>{
   order.push('person');inputs[0].value='Тестовый сотрудник';w.document.getElementById('people').style.display='none';w.document.getElementById('catalogField').style.display='';
   const avatar=w.document.createElement('div');avatar.className='personFieldAvatar';inputs[0].parentElement.append(avatar);
 };
 w.document.querySelector('#catalog td').onclick=()=>{order.push('catalog');inputs[1].value='Система А';inputs[1].parentElement.classList.add('formFieldCatalog__mainContent');w.document.getElementById('catalog').style.display='none';w.document.getElementById('dependent').style.display='';};
 const source=[{label:'Сотрудник',kind:'pyrus-person',value:'Тестовый сотрудник'},{label:'Система',kind:'pyrus-catalog',value:'Система А'},{label:'Причина',kind:'pyrus-text',value:'Тест'}].map(f=>({...f,groups:['Секция источника'],key:'label:Секция источника / '+f.label+':'+f.kind}));
 const first=w.pyrusTransfer.preview(source,false)[0];assert.equal(first.reason,'');
 const results=await w.pyrusTransfer.apply(source,source.map(f=>f.key),false);
 assert.ok(results.every(r=>r.status==='dispatched'),JSON.stringify(results));assert.deepEqual(order,['person','catalog']);
 assert.equal(w.document.querySelector('.multiLineInputContent').textContent,'Тест');assert.equal(w.pyrusTransfer.capture()[0].kind,'pyrus-person');w.close();
});
test('fallback matching refuses competing source names and conflicting field IDs',()=>{
 const w=page(row('Имя','<input>'));
 const source=[{key:'label:A/Имя:text',label:'Имя',kind:'text',value:'a'},{key:'label:B/Имя:text',label:'Имя',kind:'text',value:'b'}];
 const result=w.pyrusTransfer.preview(source,true);assert.ok(result.every(r=>/Неоднозначное/.test(r.reason)&&!r.deferred));
 w.document.querySelector('.formFieldBaseWrapper').setAttribute('data-field-id','target-id');
 const [conflict]=w.pyrusTransfer.preview([{key:'field:source-id:text',fieldId:'source-id',label:'Имя',kind:'text',value:'x'}],true);
 assert.equal(conflict.deferred,true);w.close();
});
test('Pyrus uses only title text and leaves required markers and tooltips out of matching',()=>{
 const html=row('ignore','<input>');const w=page(html);
 w.document.querySelector('.formFieldBaseWrapper__titleWrapper').innerHTML='<span class="formFieldTitle__textValue">Название</span><span>*</span><span>Подсказка</span>';
 assert.equal(w.pyrusTransfer.capture()[0].label,'Название');w.close();
});
test('empty source group metadata opens target sections and exposes the missing catalog',async()=>{
 const w=page('<div class="formField"><div class="formFieldGroupTitle">Доступы</div><div id="closed" style="display:none">'+row('Система','<div class="formFieldCatalog__content"><input role="combobox" aria-owns="catalog"></div>')+'</div></div><table id="catalog"><tbody><tr><td>Тестовая система</td></tr></tbody></table>');
 const title=w.document.querySelector('.formFieldGroupTitle');title.onclick=()=>{title.classList.add('formFieldGroupTitle_expanded');w.document.getElementById('closed').style.display='';};
 const input=w.document.querySelector('input');w.document.querySelector('#catalog td').onclick=()=>{input.value='Тестовая система';w.document.getElementById('catalog').style.display='none';};
 const source=[{key:'label:Система:pyrus-catalog',label:'Система',kind:'pyrus-catalog',value:'Тестовая система',groups:[]}];
 assert.equal(w.pyrusTransfer.preview(source,false)[0].deferred,true);
 const report=await w.pyrusExpand.run({groupTitles:[],fields:source});assert.equal(report.clicked,1);assert.ok(title.classList.contains('formFieldGroupTitle_expanded'));
 const [result]=await w.pyrusTransfer.apply(source,[source[0].key],false);assert.equal(result.status,'dispatched');w.close();
});
test('captures expanded titles independently of fields and leaves collapsed source sections alone',()=>{
 const w=page('<div class="formField"><div class="formFieldGroupTitle formFieldGroupTitle_expanded"><span class="formFieldTitle__textValue">Открытая</span><span>подсказка</span></div></div><div class="formField"><div class="formFieldGroupTitle">Закрытая</div></div>');
 let clicks=0;w.document.querySelectorAll('.formFieldGroupTitle').forEach(el=>el.onclick=()=>clicks++);
 const titles=w.pyrusExpand.openedTitles();assert.equal(titles.length,1);assert.equal(titles[0],'Открытая');assert.equal(clicks,0);w.close();
});

test('closed source reads disabled fields and view-only values without enabling target writes',()=>{
 const wrap=(name,html)=>`<div class="formField"><div class="formFieldBaseWrapper"><div class="formFieldBaseWrapper__content_locked"><div class="formFieldBaseWrapper__titleWrapper"><span class="formFieldTitle__textValue">${name}</span></div>${html}</div></div></div>`;
 const w=page(wrap('Дата','<input disabled value="02.11.2026">')+wrap('Флаг','<div class="checkbox checkbox_disabled"><input disabled type="checkbox" checked></div>')+wrap('Текст','<div class="multiLineInputContent" contenteditable="false">Описание</div>')+wrap('Система','<div class="formFieldSimpleView formFieldInputCompletion">Система А</div>')+wrap('Методы','<div class="horizontalMultiInput"><div class="multiInputToken"><span class="token__text">GET</span></div><div class="multiInputToken"><span class="token__text">POST</span></div><div style="display:none"><div class="formFieldSimpleView formFieldInputCompletion"><span class="formFieldSimpleView__placeholder">Выберите</span></div></div></div><button class="formFieldRadio__button"></button>'));
 let changes=0;w.document.addEventListener('input',()=>changes++);w.document.addEventListener('click',()=>changes++);
 const fields=w.pyrusTransfer.capture();assert.equal(fields.length,5);
 assert.deepEqual(JSON.parse(JSON.stringify(fields.map(f=>f.value))),['02.11.2026',true,'Описание','Система А',['GET','POST']]);
 assert.equal(fields[3].kind,'pyrus-choice');assert.equal(fields[4].kind,'pyrus-multi-choice');
 assert.ok(w.pyrusTransfer.preview(fields,true).every(f=>f.reason));assert.equal(changes,0);
 w.close();
});

test('closed-task person view captures only name and transfers to empty person picker',async()=>{
 const wrap=body=>`<div class="formFieldBaseWrapper"><div class="formFieldBaseWrapper__titleWrapper"><span class="formFieldTitle__textValue">Ответственный за проверку результата</span></div>${body}</div>`;
 const source=page(wrap('<span class="formFieldPersonView"><span class="avatarWithTextImage"><div class="personFieldAvatar"><div class="avatarInitials">ИТ</div></div></span><span class="avatarWithTextContent">Иван Тестовый</span></span>'));
 let clicks=0;source.document.addEventListener('click',()=>clicks++);
 const fields=source.pyrusTransfer.capture();assert.equal(fields.length,1);assert.equal(fields[0].kind,'pyrus-person');assert.equal(fields[0].value,'Иван Тестовый');assert.equal(clicks,0);
 assert.ok(source.pyrusTransfer.preview(fields,true)[0].reason);
 const target=page(wrap('<input role="combobox" aria-controls="people">')+'<div id="people" class="inputCompletion__popup"><div class="completionMenuItem"><span class="completionMenuItem__name">Иван Тестовый</span></div></div>');
 target.document.querySelector('.completionMenuItem__name').onclick=()=>{target.document.querySelector('input').value='Иван Тестовый';};
 const result=await target.pyrusTransfer.apply(fields,[fields[0].key],true);
 assert.equal(result[0].status,'dispatched');assert.equal(target.document.querySelector('input').value,'Иван Тестовый');source.close();target.close();
});

test('plain text fields skip long mutation waits when confirmed immediately while still discovering conditional fields',async()=>{
 const row=(name,val='',hidden=false)=>`<div class="formFieldBaseWrapper"${hidden?' style="display:none"':''}><div class="formFieldBaseWrapper__titleWrapper"><span class="formFieldTitle__textValue">${name}</span></div><input type="text" value="${val}"></div>`;
 const sourceHtml=Array.from({length:8},(_,i)=>row('Поле '+(i+1),'Значение '+(i+1))).join('')+row('Зависимое','Появилось');
 const targetHtml=Array.from({length:8},(_,i)=>row('Поле '+(i+1),'')).join('')+row('Зависимое','',true);
 const source=page(sourceHtml),target=page(targetHtml);
 target.document.querySelectorAll('input')[7].addEventListener('change',()=>{
  setTimeout(()=>{target.document.querySelectorAll('.formFieldBaseWrapper')[8].style.display='';},30);
 });
 const fields=source.pyrusTransfer.capture();
 const started=Date.now();
 const results=await target.pyrusTransfer.apply(fields,fields.map(f=>f.key),true);
 const elapsed=Date.now()-started;
 assert.equal(results.length,9);assert.ok(results.every(r=>r.status==='dispatched'));
 assert.equal(target.document.querySelectorAll('input')[8].value,'Появилось');
 // Without fast leaf verification, 9 fields x 300ms would exceed 2700ms.
 assert.ok(elapsed<1500,'expected fast leaf fill, took '+elapsed+'ms');
 source.close();target.close();
});

test('table cell values ending with an asterisk are preserved while required header asterisks are stripped',async()=>{
 const html='<div class="viewTableFieldNew"><div class="viewTableFieldNew__title"><span class="formFieldTitle__textValue">Позиции *</span></div><div class="headerHolder"><table><thead><tr><th class="headerCell">Товар *</th></tr></thead></table></div><table><tbody><tr class="viewTableRow"><td class="viewTableCell"><div class="cellString__content" contenteditable="true">Итого *</div></td></tr></tbody></table></div>';
 const source=page(html),target=page(html.replace('Итого *',''));
 const fields=await source.pyrusTransfer.captureTables();
 assert.deepEqual(JSON.parse(JSON.stringify(fields[0].value)),{columns:['Товар'],rows:[['Итого *']]});
 const results=await target.pyrusTransfer.apply(fields,[fields[0].key],true);
 assert.equal(results[0].status,'dispatched');
 assert.equal(target.document.querySelector('.cellString__content').textContent,'Итого *');
 source.close();target.close();
});

test('table supports numeric, date and textarea cells while still rejecting unknown autocomplete',async()=>{
 const make=(num,dt,note)=>'<div class="viewTableFieldNew"><div class="viewTableFieldNew__title"><span class="formFieldTitle__textValue">Позиции</span></div><div class="headerHolder"><table><thead><tr><th class="headerCell">Количество</th><th class="headerCell">Дата</th><th class="headerCell">Примечание</th></tr></thead></table></div><table><tbody><tr class="viewTableRow"><td class="viewTableCell"><div class="cellNumber"><input inputmode="decimal" value="'+num+'"></div></td><td class="viewTableCell"><input class="formFieldDateInput__input" value="'+dt+'"></td><td class="viewTableCell"><textarea>'+note+'</textarea></td></tr></tbody></table></div>';
 const source=page(make('42','01.12.2026','Комментарий')),target=page(make('','',''));
 const fields=await source.pyrusTransfer.captureTables();
 const results=await target.pyrusTransfer.apply(fields,[fields[0].key],true);
 assert.equal(results[0].status,'dispatched');
 assert.equal(target.document.querySelector('input[inputmode="decimal"]').value,'42');
 assert.equal(target.document.querySelector('.formFieldDateInput__input').value,'01.12.2026');
 assert.equal(target.document.querySelector('textarea').value,'Комментарий');
 source.close();target.close();
});

test('table cellCatalog selects flat multi-column rows and two-level hierarchical paths',async()=>{
 const makeTable=val=>'<div class="viewTableFieldNew"><div class="viewTableFieldNew__title"><span class="formFieldTitle__textValue">Позиции</span></div><div class="headerHolder"><table><thead><tr><th class="headerCell">Справочник</th></tr></thead></table></div><table><tbody><tr class="viewTableRow"><td class="formCell viewTableCell"><div class="cellCatalog"><input class="cellField__focusTarget" value=""><input tabindex="-1" class="cellCatalog__input" value="'+val+'"></div></td></tr></tbody></table></div>';
 // 1. Flat 2-column catalog in .cellCatalog__popuper (real Pyrus markup)
 const flatSrc=page(makeTable('alpha.test, внутренняя')),flatTarget=page(makeTable(''));
 const flatInput=flatTarget.document.querySelector('.cellCatalog__input');
 flatInput.addEventListener('pointerdown',()=>{
  if(flatTarget.document.querySelector('.cellCatalog__popuper'))return;
  const popup=flatTarget.document.createElement('div');popup.className='cellCatalog__popuper';
  popup.innerHTML='<div class="dropdownList__wrapper"><table class="dropdownList dropdownList_table"><tbody><tr class="dropdownList__item dropdownList__item_table" title="alpha.test, внутренняя"><td class="baseTable__cell">alpha.test</td><td class="baseTable__cell">внутренняя</td></tr><tr class="dropdownList__item dropdownList__item_table" title="beta.test, внутренняя"><td class="baseTable__cell">beta.test</td><td class="baseTable__cell">внутренняя</td></tr></tbody></table></div>';
  popup.querySelectorAll('tr').forEach(tr=>tr.addEventListener('click',()=>{flatInput.value=tr.getAttribute('title');popup.remove();}));
  flatTarget.document.body.append(popup);
 });
 const flatFields=await flatSrc.pyrusTransfer.captureTables();
 const flatRes=await flatTarget.pyrusTransfer.apply(flatFields,[flatFields[0].key],true);
 assert.equal(flatRes[0].status,'dispatched');assert.equal(flatInput.value,'alpha.test, внутренняя');
 flatSrc.close();flatTarget.close();

 // 2. Two-level hierarchical catalog ("внутренняя / eas.startups.su")
 const hierSrc=page(makeTable('внутренняя / eas.startups.su')),hierTarget=page(makeTable(''));
 const hierInput=hierTarget.document.querySelector('.cellCatalog__input');
 hierInput.addEventListener('pointerdown',()=>{
  if(hierTarget.document.querySelector('.cellCatalog__popuper'))return;
  const popup=hierTarget.document.createElement('div');popup.className='cellCatalog__popuper';
  popup.innerHTML='<div class="dropdownList__wrapper"><div class="dropdownList__item">внутренняя</div><div class="dropdownList__item">внешняя</div></div>';
  popup.querySelectorAll('.dropdownList__item')[0].addEventListener('click',()=>{
   popup.innerHTML='<div class="dropdownList__wrapper"><div class="dropdownList__item">eas.startups.su</div><div class="dropdownList__item">other.startups.su</div></div>';
   popup.querySelectorAll('.dropdownList__item')[0].addEventListener('click',()=>{hierInput.value='внутренняя / eas.startups.su';popup.remove();});
  });
  hierTarget.document.body.append(popup);
 });
 const hierFields=await hierSrc.pyrusTransfer.captureTables();
 const hierRes=await hierTarget.pyrusTransfer.apply(hierFields,[hierFields[0].key],true);
 assert.equal(hierRes[0].status,'dispatched');assert.equal(hierInput.value,'внутренняя / eas.startups.su');
 hierSrc.close();hierTarget.close();

 // 3. Two-level hierarchical catalog where Level 2 opens as a second simultaneous .cellCatalog__popuper
 const dualSrc=page(makeTable('внутренняя / eas.startups.su')),dualTarget=page(makeTable(''));
 const dualInput=dualTarget.document.querySelector('.cellCatalog__input');
 dualInput.addEventListener('pointerdown',()=>{
  if(dualTarget.document.querySelector('.cellCatalog__popuper'))return;
  const popup1=dualTarget.document.createElement('div');popup1.className='cellCatalog__popuper';
  popup1.innerHTML='<div class="dropdownList__wrapper"><div class="dropdownList__item">внутренняя</div><div class="dropdownList__item">внешняя</div></div>';
  popup1.querySelectorAll('.dropdownList__item')[0].addEventListener('click',()=>{
   const popup2=dualTarget.document.createElement('div');popup2.className='cellCatalog__popuper';
   popup2.innerHTML='<div class="dropdownList__wrapper"><div class="dropdownList__item">eas.startups.su</div><div class="dropdownList__item">other.startups.su</div></div>';
   popup2.querySelectorAll('.dropdownList__item')[0].addEventListener('click',()=>{dualInput.value='внутренняя / eas.startups.su';popup1.remove();popup2.remove();});
   dualTarget.document.body.append(popup2);
  });
  dualTarget.document.body.append(popup1);
 });
 const dualFields=await dualSrc.pyrusTransfer.captureTables();
 const dualRes=await dualTarget.pyrusTransfer.apply(dualFields,[dualFields[0].key],true);
 assert.equal(dualRes[0].status,'dispatched');assert.equal(dualInput.value,'внутренняя / eas.startups.su');
 dualSrc.close();dualTarget.close();
});
