(() => {
  const norm=v=>String(v??'').normalize('NFKC').replace(/\s+/g,' ').replace(/\s*\*\s*$/,'').trim();
  const normValue=v=>String(v??'').normalize('NFKC').replace(/\s+/g,' ').trim();
  const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const roots=()=>[...document.querySelectorAll('.viewTableFieldNew')].filter(visible);
  const own=(root,selector)=>[...root.querySelectorAll(selector)].filter(el=>el.closest('.viewTableFieldNew')===root);
  function columns(root){
    const headers=own(root,'.headerHolder tr,.viewTableHeader tr,thead tr');
    const row=headers.find(el=>visible(el)&&el.querySelector('.headerCell'));
    return row?[...row.querySelectorAll('.headerCell')].map(el=>norm(el.textContent)):[];
  }
  const rowSelector='tbody tr.viewTableRow,tbody tr.formRow,tbody tr';
  const visibleRow=el=>visible(el)&&!el.closest('tfoot,thead');
  const rows=root=>own(root,rowSelector).filter(visibleRow);
  function rowAt(root,index){
    // Resolve the live rendered row in the same order as rows(), without
    // measuring every later row for each cell near the top of a large table.
    for(const row of own(root,rowSelector))if(visibleRow(row)&&index--===0)return row;
  }
  const cells=row=>{
    const direct=[...row.children].filter(el=>el.matches('td,[role="cell"],[role="gridcell"]'));
    // Pyrus marks data cells explicitly. Row numbers, selection controls and
    // virtualization spacer cells must not shift the column mapping.
    const dataCells=direct.filter(el=>el.matches('.viewTableCell,[data-col-idx]'));
    if(dataCells.length)return dataCells;
    return direct.filter(el=>!el.matches('.formCell_sticky,.stickyCell,.formCell_centralized')&&!el.querySelector('.stickyCell__rowSymbol'));
  };
  function read(cell){
    const text=cell.querySelector('.cellString__content');
    if(text)return normValue(text.innerText??text.textContent);
    const input=cell.querySelector('input:not(.cellField__focusTarget):not([type="hidden"]),textarea,select');
    if(input)return input.type==='checkbox'?input.checked:normValue(input.value);
    return normValue(cell.textContent);
  }
  const data=root=>({columns:columns(root),rows:rows(root).map(row=>cells(row).map(read)).filter(row=>row.some(v=>v!==''&&v!==false))});
  async function prepare(root,source=false){
    root.scrollIntoView?.({block:'center',behavior:'instant'});
    let previous='',stable=0,value;
    // Scrolling starts asynchronous rendering. A single fixed delay can capture
    // an empty source or mistake an unloaded target for an unsupported table.
    for(let attempt=0;attempt<22;attempt++){
      await pause(attempt<4?50:100);
      value=data(root);
      const renderedRows=rows(root).length,signature=JSON.stringify([value,renderedRows]);
      stable=signature===previous?stable+1:0;previous=signature;
      const ready=value.columns.length&&value.columns.every(Boolean)&&(source?value.rows.length&&value.rows.every(row=>row.length===value.columns.length):renderedRows);
      if(ready&&stable>=3)break;
    }
    return value;
  }
  function mapping(wanted,actual){
    if(!wanted.length||wanted.some(c=>!c)||new Set(wanted).size!==wanted.length||new Set(actual).size!==actual.length)throw Error('table-columns-ambiguous');
    const map=wanted.map(c=>actual.indexOf(c));
    if(map.some(i=>i<0))throw Error('table-columns-missing');
    return map;
  }
  function verify(root,value,allowExtraRows=false){
    try{const actual=data(root),map=mapping(value.columns,actual.columns);
      return (allowExtraRows?actual.rows.length>=value.rows.length:actual.rows.length===value.rows.length)&&value.rows.every((row,r)=>row.every((v,c)=>JSON.stringify(v)===JSON.stringify(actual.rows[r]?.[map[c]])));
    }catch{return false;}
  }
  async function apply(root,value,setValue,prepared=false,overwrite=true){
    // The transfer already prepared this exact root before its overwrite check.
    // A second scroll and fixed delay can start the same rendering work again.
    if(!prepared){root.scrollIntoView?.({block:'center',behavior:'instant'});await pause(250);}
    const map=mapping(value.columns,columns(root));
    if(!value.rows.length)throw Error('table-source-empty');
    if(value.rows.some(row=>row.length!==value.columns.length))throw Error('table-source-incomplete');
    const populated=v=>typeof v==='string'?v.trim().length>0:v!==''&&v!==false&&v!=null;
    const extraRows=rows(root).slice(value.rows.length).filter(row=>cells(row).some(cell=>populated(read(cell)))).length;
    if(overwrite&&extraRows)throw Error('table-extra-target-rows');
    const expected={columns:[...value.columns],rows:value.rows.map(row=>[...row])};
    let preservedCells=0,writtenCells=0;
    for(let r=0;r<value.rows.length;r++){
      let current=rowAt(root,r);
      if(!current){
        const buttons=own(root,'.addRowButton').filter(visible);
        if(buttons.length!==1)throw Error('table-add-row-ambiguous');
        buttons[0].scrollIntoView?.({block:'nearest',behavior:'instant'});
        buttons[0].click();
        for(let attempt=0;attempt<20&&!rowAt(root,r);attempt++)await pause(100);
        current=rowAt(root,r);if(!current)throw Error('table-row-not-added');
      }
      for(let c=0;c<map.length;c++){
        globalThis.pyrusProgress?.update({detail:'Таблица · строка '+(r+1)+' из '+value.rows.length+' · столбец '+(c+1)+' из '+map.length});
        const cell=cells(rowAt(root,r)||{children:[]})[map[c]],valueToWrite=value.rows[r][c];
        if(!cell)throw Error('table-cell-missing');
        const currentValue=read(cell);
        if(JSON.stringify(currentValue)===JSON.stringify(valueToWrite))continue;
        if(!overwrite&&populated(currentValue)){expected.rows[r][c]=currentValue;preservedCells++;continue;}
        if(!populated(currentValue)&&!populated(valueToWrite)){expected.rows[r][c]=currentValue;continue;}
        let el=cell.querySelector('.cellString__content[contenteditable="true"],input:not(.cellField__focusTarget):not([type="hidden"]),textarea,select');
        if(!el){cell.click();await pause(100);el=cell.querySelector('[contenteditable="true"],input:not(.cellField__focusTarget):not([type="hidden"]),textarea,select');}
        if(!el||el.disabled||el.readOnly)throw Error('table-editor-unsupported');
        const kind=el.matches('.cellString__content[contenteditable="true"]')?'pyrus-text'
          :el.matches('.cellCatalog__input')?'pyrus-catalog'
          :el.matches('.cellRadioButton__input,[role="combobox"]')?'pyrus-choice'
          :el.type==='checkbox'?'checkbox'
          :el.tagName==='SELECT'?'select'
          :el.tagName==='TEXTAREA'&&!el.hasAttribute('aria-autocomplete')?'textarea'
          :(el.closest('.cellString__main,.cellNumber,.cellMoney,.cellDate,.cellTime,.cellText')||el.matches('.formFieldDateInput__input,[type="number"],[type="date"],[type="time"],[type="datetime-local"],[inputmode="decimal"],[inputmode="numeric"]'))&&!el.hasAttribute('aria-autocomplete')&&!el.closest('[role="combobox"],.formFieldCatalog__content,.formFieldCatalog__mainContent,.formFieldPerson')?'text'
          :null;
        if(!kind)throw Error('table-editor-unsupported');
        if(el.closest('.horizontalMultiInput')||el.matches('[type="file"],[type="password"]'))throw Error('table-editor-unsupported');
        const resolve=()=>cells(rowAt(root,r)||{children:[]})[map[c]]?.querySelector('.cellRadioButton__input,.cellCatalog__input');
        await setValue({el,kind,resolve},valueToWrite);
        let accepted=false;
        for(let attempt=0;attempt<15;attempt++){const live=cells(rowAt(root,r)||{children:[]})[map[c]];if(live&&JSON.stringify(read(live))===JSON.stringify(valueToWrite)){accepted=true;break;}await pause(attempt<2?25:attempt<5?50:100);}
        if(!accepted)throw Error('table-cell-not-confirmed');
        writtenCells++;
      }
    }
    if(!verify(root,expected,!overwrite))throw Error('table-not-confirmed');
    return {expected,allowExtraRows:!overwrite,preservedCells,writtenCells,extraRows};
  }
  async function prepareCapture(){
    const tableRoots=roots();
    if(!tableRoots.length)return new Map();
    const scrollContainers=new Set();
    if(document.scrollingElement)scrollContainers.add(document.scrollingElement);
    for(const root of tableRoots){
      for(let el=root.parentElement;el;el=el.parentElement)scrollContainers.add(el);
    }
    const positions=[...scrollContainers].filter(el=>el===document.scrollingElement||el.scrollHeight>el.clientHeight||el.scrollWidth>el.clientWidth||el.scrollTop||el.scrollLeft).map(el=>[el,el.scrollTop,el.scrollLeft]);
    const captured=new Map();
    try{for(const root of tableRoots){
      captured.set(root,await prepare(root,true));
    }}finally{for(const [el,top,left] of positions){el.scrollTop=top;el.scrollLeft=left;}}
    return captured;
  }
  // Replacement addresses individual rendered cells; it never rewrites a whole table.
  function replacementCells(readback=false){
    return roots().flatMap(root=>{
      const tableRows=rows(root),tableCols=columns(root);
      const title=norm(root.querySelector('.viewTableFieldNew__title .formFieldTitle__textValue,.viewTableFieldNew__title')?.textContent)||'Таблица';
      return tableRows.flatMap((row,r)=>cells(row).map((cell,c)=>{
        const el=cell.querySelector('.cellString__content,input:not(.cellField__focusTarget):not([type="hidden"]),textarea,select');
        if(!el || !visible(el) || (!readback&&(el.disabled || el.readOnly || el.closest('[contenteditable="false"]'))) || el.closest('.horizontalMultiInput'))return null;
        const kind=el.matches(readback?'.cellString__content':'.cellString__content[contenteditable="true"]')?'pyrus-text':el.matches('.cellRadioButton__input')?'pyrus-choice':el.tagName==='SELECT'&&!el.multiple?'select':el.tagName==='TEXTAREA'?'textarea':el.closest('.cellString__main')&&el.matches('input[type="text"],input:not([type])')&&!el.hasAttribute('aria-autocomplete')?'text':null;
        if(!kind)return null;
        const value=kind==='pyrus-text'?(el.innerText??el.textContent):el.value;
        return {el,cell,root,r,c,rowCount:tableRows.length,columnNames:tableCols,kind,value,label:title+' · строка '+(r+1)+' · '+(tableCols[c]||'столбец '+(c+1)),resolve:()=>cells(rowAt(root,r)||{children:[]})[c]?.querySelector('.cellRadioButton__input')};
      }).filter(Boolean));
    });
  }
  globalThis.pyrusTables={roots,data,prepare,verify,apply,prepareCapture,replacementCells};
})();
