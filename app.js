'use strict';
// New modes register sections and a layout function here, without changing the editor/export pipeline.
const MONTHS=['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
let exportMonths=new Set([0,1,2,3,4,5]);
const EN_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const PRESETS={seasons:['春','夏','秋','冬'],feelings:['喜','怒','哀','乐'],passions:['爱','恨','嗔','痴']};
const FONTS={serif:'"Source Han Serif SC", "Noto Serif CJK SC", "SimSun", serif',song:'"SimSun", "Songti SC", serif',sans:'"SimHei", "Microsoft YaHei", sans-serif',huiwen:'"HuiwenWeb", serif',custom:'"UserFont", "SimSun", serif'};
const PALETTES=[{name:'苔绿纸笺',accent:'#65734f',paper:'#faf9f0',ink:'#3c4435'},{name:'玫瑰旧信',accent:'#a66d76',paper:'#fff5f2',ink:'#574149'},{name:'雾蓝诗集',accent:'#5d7c91',paper:'#f2f7f9',ink:'#344854'},{name:'焦糖书页',accent:'#9a714e',paper:'#f4ead8',ink:'#514234'},{name:'墨色留白',accent:'#505050',paper:'#fafafa',ink:'#282828'}];
const KEY='shiju-draft-v1', W=900;
const $=id=>document.getElementById(id);
const newEntry=(indent=false,alignment='left')=>({html:'',title:'',showTitle:true,bodyAlignment:['left','center','right'].includes(alignment)?alignment:'left',firstLineIndent:!!indent});
function initialState(){return {version:1,defaultFirstLineIndent:false,defaultBodyAlignment:'left',mode:'monthly',year:new Date().getFullYear(),author:'',title:'文手年终总结',subtitle:'',theme:'notes',...PALETTES[0],font:'serif',fontSize:24,lineHeight:1.9,alignment:'alternate',separator:'notes',showTitles:true,texture:true,hideEmpty:false,preset:'seasons',keywordLayout:'grid',keywords:['春','夏','秋','冬'],monthly:Array.from({length:12},()=>[newEntry()]),keywordEntries:Array.from({length:4},()=>[newEntry()]),quality:1};}
function sanitize(html){const doc=new DOMParser().parseFromString(String(html),'text/html');const out=document.createElement('div');function walk(n,parent){if(n.nodeType===3){parent.append(document.createTextNode(n.textContent));return;}if(n.nodeType!==1)return;if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG','IMG'].includes(n.tagName))return;const tags={B:'b',STRONG:'b',I:'i',EM:'i',U:'u',BR:'br',P:'div',DIV:'div'};const tag=tags[n.tagName];let dest=parent;if(tag){dest=document.createElement(tag);parent.append(dest);}for(const child of n.childNodes)walk(child,dest);}for(const n of doc.body.childNodes)walk(n,out);return out.innerHTML;}
function normalize(raw){if(!raw||raw.version!==1)throw Error('不支持的备份格式');const s=initialState();if(typeof raw.firstLineIndent!=='boolean')s.firstLineIndent=raw.theme==='book';for(const k of ['author','title','subtitle'])if(typeof raw[k]==='string')s[k]=raw[k].slice(0,k==='subtitle'?240:60);for(const [k,allowed] of Object.entries({mode:['monthly','keywords'],keywordLayout:['grid','column'],theme:['notes','classic','book'],font:Object.keys(FONTS),alignment:['left','right','center','alternate'],bodyAlignment:['left','center','right'],defaultBodyAlignment:['left','center','right'],separator:['notes','dashed','solid'],preset:[...Object.keys(PRESETS),'custom']}))if(allowed.includes(raw[k]))s[k]=raw[k];for(const k of ['accent','paper','ink'])if(/^#[0-9a-f]{6}$/i.test(raw[k]))s[k]=raw[k];for(const k of ['showTitles','texture','hideEmpty','firstLineIndent','defaultFirstLineIndent'])if(typeof raw[k]==='boolean')s[k]=raw[k];for(const [k,min,max] of [['year',1900,9999],['fontSize',18,34],['lineHeight',1.4,2.4],['quality',1,2]])if(Number.isFinite(+raw[k]))s[k]=Math.max(min,Math.min(max,+raw[k]));if(Array.isArray(raw.keywords)&&raw.keywords.length>=4&&raw.keywords.length<=24&&raw.keywords.length%2===0)s.keywords=raw.keywords.map(x=>String(x).slice(0,12));for(const [key,len] of [['monthly',12],['keywordEntries',s.keywords.length]])if(Array.isArray(raw[key])&&raw[key].length===len)s[key]=raw[key].map(entries=>Array.isArray(entries)&&entries.length?entries.slice(0,40).map(e=>({html:sanitize(String(e.html||'').slice(0,100000)),title:String(e.title||'').slice(0,100),showTitle:e.showTitle!==false,bodyAlignment:['left','center','right'].includes(e.bodyAlignment)?e.bodyAlignment:(s.bodyAlignment||'left'),firstLineIndent:typeof e.firstLineIndent==='boolean'?e.firstLineIndent:!!s.firstLineIndent})):[newEntry(s.defaultFirstLineIndent,s.defaultBodyAlignment)]);while(s.keywordEntries.length<s.keywords.length)s.keywordEntries.push([newEntry(s.defaultFirstLineIndent,s.defaultBodyAlignment)]);for(const entries of [...s.monthly,...s.keywordEntries])for(const entry of entries){if(['left','center','right'].includes(raw.defaultBodyAlignment))entry.bodyAlignment=s.defaultBodyAlignment;if(typeof raw.defaultFirstLineIndent==='boolean')entry.firstLineIndent=s.defaultFirstLineIndent;}delete s.bodyAlignment;delete s.firstLineIndent;return s;}
let state=initialState(),activeSection=0,saveTimer,drawTimer,toastTimer,commands=[],pageHeight=0,exportURLs=[],fontLoaded=false;
try{const saved=localStorage.getItem(KEY);if(saved)state=normalize(JSON.parse(saved));}catch{setTimeout(()=>toast('无法读取本地草稿，建议使用备份文件恢复。'),400);}
if(state.title==='我的年度文字选集')state.title='文手年终总结';
if(state.subtitle==='在日子里写作，在文字里重逢。\n献给这一年，所有未曾停笔的时刻。')state.subtitle='';
const MODES={monthly:{label:'按月总结',sections:s=>MONTHS,entries:s=>s.monthly,layout:layoutMonthly},keywords:{label:'按关键词',sections:s=>s.keywords,entries:s=>s.keywordEntries,layout:layoutKeywords}};
window.YearSummaryModes=MODES;
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3500);}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));$('save-status').textContent='草稿已保存';}catch{$('save-status').textContent='保存失败，请备份';toast('浏览器存储不可用或已满，请导出备份。');}}
function changed(){clearTimeout(saveTimer);clearTimeout(drawTimer);$('save-status').textContent='正在保存…';saveTimer=setTimeout(save,350);drawTimer=setTimeout(renderPreview,180);}
function switchTab(name){document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===name)));for(const k of ['content','appearance','output'])$(k+'-panel').hidden=k!==name;}
function setupControls(){renderExportMonths();$('add-keywords').disabled=state.keywords.length>=24;$('remove-keywords').disabled=state.keywords.length<=4;$('keyword-count').textContent=state.keywords.length+' 个格子';for(const [id,key] of Object.entries({year:'year',author:'author',title:'title',subtitle:'subtitle',preset:'preset','keyword-layout':'keywordLayout',accent:'accent',paper:'paper',ink:'ink',font:'font','font-size':'fontSize','line-height':'lineHeight',alignment:'alignment',separator:'separator',quality:'quality'}))$(id).value=state[key];for(const [id,key] of Object.entries({'hide-empty':'hideEmpty','show-titles':'showTitles',texture:'texture'}))$(id).checked=state[key];$('font-size-value').textContent=state.fontSize+' px';$('line-height-value').textContent=state.lineHeight.toFixed(1);document.querySelectorAll('[data-theme]').forEach(b=>b.classList.toggle('active',b.dataset.theme===state.theme));$('mode-switch').replaceChildren(...Object.entries(MODES).map(([key,mode])=>{const b=document.createElement('button');b.textContent=mode.label;b.classList.toggle('active',state.mode===key);b.onclick=()=>{state.mode=key;activeSection=0;setupControls();renderEditor();changed();};return b;}));$('keyword-settings').hidden=state.mode!=='keywords';$('hide-empty').parentElement.hidden=state.mode!=='monthly';$('section-label').textContent=state.mode==='monthly'?'月份片段':'关键词片段';$('custom-keywords').replaceChildren(...state.keywords.map((word,i)=>{const input=document.createElement('input');input.value=word;input.maxLength=12;input.setAttribute('aria-label','关键词 '+(i+1));input.oninput=()=>{state.keywords[i]=input.value;state.preset='custom';$('preset').value='custom';renderPicker();$('active-label').textContent=sectionNames()[activeSection]||'未命名';changed();};return input;}));$('palettes').replaceChildren(...PALETTES.map(p=>{const b=document.createElement('button');b.title=p.name;b.setAttribute('aria-label',p.name);b.classList.toggle('active',state.accent===p.accent&&state.paper===p.paper);const dot=document.createElement('span');dot.className='swatch';dot.style.background=`linear-gradient(135deg,${p.accent} 50%,${p.paper} 50%)`;b.append(dot);b.onclick=()=>{Object.assign(state,{accent:p.accent,paper:p.paper,ink:p.ink});setupControls();changed();};return b;}));}
const sectionNames=()=>MODES[state.mode].sections(state);
const sectionEntries=()=>MODES[state.mode].entries(state);
function plain(html){const el=document.createElement('div');el.innerHTML=sanitize(html);return el.textContent||'';}
function renderPicker(){$('section-picker').replaceChildren(...sectionNames().map((name,i)=>{const b=document.createElement('button');b.textContent=name||'未命名';b.classList.toggle('active',i===activeSection);b.classList.toggle('filled',sectionEntries()[i].some(e=>plain(e.html).trim()));b.onclick=()=>{activeSection=i;renderEditor();};return b;}));}
function setIndentDefault(entry,checked){
 state.defaultFirstLineIndent=!!checked;
 entry.firstLineIndent=!!checked;
 for(const sections of [state.monthly,state.keywordEntries]){
  for(const entries of sections){
   for(const other of entries){
    other.firstLineIndent=!!checked;
   }
  }
 }
}
function setAlignmentDefault(entry,alignment){
 if(!['left','center','right'].includes(alignment))return;
 state.defaultBodyAlignment=alignment;
 entry.bodyAlignment=alignment;
 for(const sections of [state.monthly,state.keywordEntries]){
  for(const entries of sections){
   for(const other of entries){
    other.bodyAlignment=alignment;
   }
  }
 }
}
function entryLayoutControls(entry,index){
 const controls=document.createElement('div');
 controls.className='entry-bottom';
 const label=document.createElement('label');label.textContent='正文对齐（同步全部片段）';
 const select=document.createElement('select');select.setAttribute('aria-label','片段 '+(index+1)+' 正文对齐');
 for(const [value,name] of [['left','居左'],['center','居中'],['right','居右']]){
  const option=document.createElement('option');option.value=value;option.textContent=name;select.append(option);
 }
 select.value=entry.bodyAlignment||'left';
 select.onchange=()=>{setAlignmentDefault(entry,select.value);renderEditor();changed();};
 label.append(select);
 const indentLabel=document.createElement('label');indentLabel.className='check';
 const input=document.createElement('input');input.type='checkbox';input.checked=!!entry.firstLineIndent;
 input.setAttribute('aria-label','片段 '+(index+1)+' 首行缩进两字');
 input.onchange=()=>{setIndentDefault(entry,input.checked);renderEditor();changed();};
 indentLabel.append(input,document.createTextNode('每段首行缩进两字（同步全部片段）'));
 controls.append(label,indentLabel);
 return controls;
}
function renderEditor(){renderPicker();$('active-label').textContent=sectionNames()[activeSection]||'未命名';$('entries').replaceChildren();sectionEntries()[activeSection].forEach((entry,index)=>{const card=document.createElement('div');card.className='entry';const bar=document.createElement('div');bar.className='format-bar';const editor=document.createElement('div');editor.className='rich-editor';editor.contentEditable='true';editor.setAttribute('role','textbox');editor.setAttribute('aria-multiline','true');editor.setAttribute('aria-label',`${sectionNames()[activeSection]}片段 ${index+1}`);editor.dataset.placeholder='输入正文';editor.innerHTML=sanitize(entry.html);for(const [label,cmd,title] of [['B','bold','加粗'],['I','italic','斜体'],['U','underline','下划线'],['清除','removeFormat','清除格式']]){const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);if(cmd==='bold')b.style.fontWeight='bold';if(cmd==='italic')b.style.fontStyle='italic';if(cmd==='underline')b.style.textDecoration='underline';b.onmousedown=e=>e.preventDefault();b.onclick=()=>{editor.focus();document.execCommand(cmd,false,null);entry.html=sanitize(editor.innerHTML);changed();};bar.append(b);}const remove=document.createElement('button');remove.textContent='删除';remove.className='remove';remove.onclick=()=>{if((plain(entry.html).trim()||entry.title)&&!confirm('删除这个片段？此操作无法撤销。'))return;sectionEntries()[activeSection].splice(index,1);if(!sectionEntries()[activeSection].length)sectionEntries()[activeSection].push(newEntry(state.defaultFirstLineIndent,state.defaultBodyAlignment));renderEditor();changed();};bar.append(remove);editor.oninput=()=>{entry.html=sanitize(editor.innerHTML);renderPicker();changed();};editor.onpaste=e=>{e.preventDefault();const text=e.clipboardData.getData('text/plain');document.execCommand('insertText',false,text);entry.html=sanitize(editor.innerHTML);changed();};const bottom=document.createElement('div');bottom.className='entry-bottom';const titleLabel=document.createElement('label');titleLabel.textContent='作品标题 · 可选';const input=document.createElement('input');input.value=entry.title;input.placeholder='例如：写给春天的第十二封信';input.maxLength=100;input.oninput=()=>{entry.title=input.value;changed();};titleLabel.append(input);const checkLabel=document.createElement('label');checkLabel.className='check';const check=document.createElement('input');check.type='checkbox';check.checked=entry.showTitle;check.onchange=()=>{entry.showTitle=check.checked;changed();};checkLabel.append(check,document.createTextNode('显示此片段的标题'));bottom.append(titleLabel,checkLabel);card.append(bar,entryLayoutControls(entry,index),editor,bottom);$('entries').append(card);});}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));$('export-top').onclick=()=>{switchTab('output');$('output-panel').scrollIntoView({behavior:'smooth',block:'start'});};
for(const [id,key] of Object.entries({year:'year',author:'author',title:'title',subtitle:'subtitle',accent:'accent',paper:'paper',ink:'ink',font:'font','font-size':'fontSize','line-height':'lineHeight',alignment:'alignment','keyword-layout':'keywordLayout',separator:'separator',quality:'quality'}))$(id).addEventListener('input',()=>{state[key]=['year','fontSize','lineHeight','quality'].includes(key)?Number($(id).value):$(id).value;if(id==='font'){huiwenFailed=false;if(state.font!=='huiwen')$('font-note').textContent='使用设备已有字体；导入字体仅本次会话有效。';}if(id==='font'&&state.font==='custom'&&!fontLoaded)toast('请先导入本地字体；当前暂用系统宋体。');$('font-size-value').textContent=state.fontSize+' px';$('line-height-value').textContent=state.lineHeight.toFixed(1);changed();});
for(const [id,key] of Object.entries({'hide-empty':'hideEmpty','show-titles':'showTitles',texture:'texture'}))$(id).onchange=()=>{state[key]=$(id).checked;changed();};
document.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>{state.theme=b.dataset.theme;setupControls();changed();});function addKeywordPair(){
 if(state.keywords.length>=24)return;
 for(let n=0;n<2;n++){
  state.keywords.push('关键词'+(state.keywords.length+1));
  state.keywordEntries.push([newEntry(state.defaultFirstLineIndent,state.defaultBodyAlignment)]);
 }
}
$('add-keywords').onclick=()=>{addKeywordPair();setupControls();renderEditor();changed();};
$('remove-keywords').onclick=()=>{
 if(state.keywords.length<=4)return;
 if(state.keywordEntries.slice(-2).flat().some(e=>plain(e.html).trim()||e.title.trim())&&!confirm('最后两个格子包含文字，确定删除这两个格子？'))return;
 state.keywords.splice(-2);state.keywordEntries.splice(-2);
 activeSection=Math.min(activeSection,state.keywords.length-1);
 setupControls();renderEditor();changed();
};
$('preset').onchange=()=>{state.preset=$('preset').value;if(PRESETS[state.preset])state.keywords=[...PRESETS[state.preset],...state.keywords.slice(4)];setupControls();renderEditor();changed();};$('add-entry').onclick=()=>{if(sectionEntries()[activeSection].length>=40){toast('每组最多 40 个片段。');return;}sectionEntries()[activeSection].push(newEntry(state.defaultFirstLineIndent,state.defaultBodyAlignment));renderEditor();changed();$('entries').lastElementChild.querySelector('.rich-editor').focus();};
function downloadBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
$('backup').onclick=()=>{save();downloadBlob(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),`文手年终总结-${state.year}-备份.json`);toast('已导出备份，可在另一台设备上导入。');};
$('restore').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>8*1024*1024)throw Error('备份文件超过 8 MB');const next=normalize(JSON.parse(await file.text()));if(!confirm('导入将替换当前全部草稿。请确认已备份需要保留的内容。'))return;state=next;activeSection=0;setupControls();renderEditor();changed();toast('备份已导入。');}catch(err){toast('导入失败：'+err.message);}finally{e.target.value='';}};
$('font-file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>30*1024*1024)throw Error('字体不能超过 30 MB');const face=new FontFace('UserFont',await file.arrayBuffer());await face.load();document.fonts.add(face);fontLoaded=true;state.font='custom';$('font').value='custom';$('font-note').textContent='已载入 '+file.name+'。刷新或换设备后需重新导入。';changed();}catch(err){toast('字体载入失败：'+err.message);}finally{e.target.value='';}};

let huiwenReady=false,huiwenPromise=null,huiwenFailed=false;
const HUIWEN_URL='https://raw.githubusercontent.com/bosswnx/huiwenmincho-improved/main/%E5%8C%AF%E6%96%87%E6%98%8E%E6%9C%9D%E9%AB%94.ttf';
async function ensureHuiwen(){
 if(huiwenReady)return;
 if(huiwenPromise)return huiwenPromise;
 $('font-note').textContent='正在加载汇文明朝，首次加载可能需要一些时间…';
 huiwenPromise=(async()=>{
  let face;
  try{face=new FontFace('HuiwenWeb','local("匯文明朝體"), local("汇文明朝体"), local("Huiwen Mincho"), local("Huiwen-mincho")');await face.load();}
  catch{
   face=new FontFace('HuiwenWeb',`url("${HUIWEN_URL}") format("truetype")`);
   let timer;
   try{await Promise.race([face.load(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('字体加载超时')),25000);})]);}finally{clearTimeout(timer);}
  }
  document.fonts.add(face);huiwenReady=true;huiwenFailed=false;
  $('font-note').textContent='汇文明朝已加载。';
 })().catch(err=>{
  huiwenFailed=true;huiwenPromise=null;
  $('font-note').textContent='汇文明朝未加载成功。请检查网络，或用“导入本地字体”选择汇文明朝 TTF / OTF 文件。';
  throw err;
 });
 return huiwenPromise;
}
async function ensureSelectedFont(){
 if(state.font==='huiwen')await ensureHuiwen();
 if(state.font==='custom'&&!fontLoaded)throw Error('请重新导入本地字体后再导出。');
 await document.fonts.ready;
}

// Layout produces a display list. Preview, long images, and 3:4 tiles all paint this same list.
const measure=document.createElement('canvas').getContext('2d');
function font(size=state.fontSize,bold=false,italic=false,family=FONTS[state.font]){return `${italic?'italic ':''}${bold?'bold ':''}${size}px ${family}`;}
function rect(x,y,w,h,color){commands.push({kind:'rect',x,y,w,h,color});}
function line(x,y,w,color,dashed=false){commands.push({kind:'line',x,y,w,h:1,color,dashed});}
function text(value,x,y,size=state.fontSize,color=state.ink,opts={}){commands.push({kind:'text',value,x,y,w:W,h:size*1.5,size,color,...opts});}
function richRuns(html){const root=document.createElement('div');root.innerHTML=sanitize(html);const runs=[];function walk(node,style){if(node.nodeType===3){runs.push({text:node.textContent,...style});return;}if(node.nodeType!==1)return;const t=node.tagName;const next={...style,bold:style.bold||t==='B',italic:style.italic||t==='I',underline:style.underline||t==='U'};if(t==='BR'){runs.push({text:'\n',...style});return;}if(t==='DIV'&&runs.length&&!runs.at(-1).text.endsWith('\n'))runs.push({text:'\n',...style});for(const child of node.childNodes)walk(child,next);if(t==='DIV'&&runs.length&&!runs.at(-1).text.endsWith('\n'))runs.push({text:'\n',...style});}for(const child of root.childNodes)walk(child,{});if(runs.length)runs.at(-1).text=runs.at(-1).text.replace(/\n$/,'');return runs;}
// Keep closing punctuation with preceding text, and opening punctuation with following text.
// Group across rich-text runs so formatting changes cannot introduce illegal line breaks.
const LINE_START_FORBIDDEN=new Set(Array.from('，。！？；：、,.!?;:%％‰°）］｝〉》」』】〕〗〙〛’”…—～'));
const LINE_END_FORBIDDEN=new Set(Array.from('（［｛〈《「『【〔〖〘〚‘“'));
function flow(runs,x,y,width,size=state.fontSize,color=state.ink,lineHeight=state.lineHeight,indent=false,alignment='left'){
 const lh=size*lineHeight;
 let cy=y,cx=x+(indent?size*2:0),paragraph=[];
 function measured(value,style){
  measure.font=font(size,style.bold,style.italic);
  return {value,width:measure.measureText(value).width,style};
 }
 function groupsFor(parts){
  const groups=[];
  for(const part of parts){
   const previous=groups[groups.length-1];
   const last=previous?previous.parts.map(p=>p.value).join('').trimEnd().slice(-1):'';
   const attach=previous&&(LINE_START_FORBIDDEN.has(Array.from(part.value)[0])||LINE_END_FORBIDDEN.has(last)||/^\s+$/.test(part.value));
   if(attach){previous.parts.push(part);previous.width+=part.width;}
   else groups.push({parts:[part],width:part.width});
  }
  return groups;
 }
 function flush(){
  const first=commands.length,paragraphY=cy;
  let groups=groupsFor(paragraph);
  // An overlong English word can break internally, while its final punctuation stays attached.
  groups=groups.flatMap(group=>group.width>width&&group.parts.some(p=>Array.from(p.value).length>1)
   ?groupsFor(group.parts.flatMap(p=>Array.from(p.value).map(ch=>measured(ch,p.style)))):[group]);
  for(const group of groups){
   if(cx+group.width>x+width&&cx>x){cx=x;cy+=lh;}
   for(const part of group.parts){
    text(part.value,cx,cy,size,color,{bold:part.style.bold,italic:part.style.italic,underline:part.style.underline});
    cx+=part.width;
   }
  }
  if(alignment==='center'||alignment==='right'){
   const rows=new Map();
   for(const c of commands.slice(first)){if(!rows.has(c.y))rows.set(c.y,[]);rows.get(c.y).push(c);}
   for(const row of rows.values()){
    const firstChar=row[0],last=row[row.length-1];measure.font=font(last.size,last.bold,last.italic);
    const end=last.x+measure.measureText(last.value).width;
    const left=x+(indent&&firstChar.y===paragraphY?size*2:0);
    const shift=alignment==='right'?x+width-end:(left+x+width-firstChar.x-end)/2;
    row.forEach(c=>c.x+=shift);
   }
  }
  paragraph=[];
 }
 for(const run of runs){
  const tokens=run.text.replace(/\r\n?/g,'\n').match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*|\n|[^\n]/gu)||[];
  for(const token of tokens){
   if(token==='\n'){flush();cx=x+(indent?size*2:0);cy+=lh;}
   else paragraph.push(measured(token,run));
  }
 }
 flush();
 return cy+lh;
}
function plainFlow(value,x,y,width,size,color,opts={}){
 const first=commands.length;
 const bottom=flow([{text:value,...opts}],x,y,width,size,color,opts.lineHeight||1.7);
 if(opts.align==='right'){
  const rows=new Map();
  for(const c of commands.slice(first)){if(!rows.has(c.y))rows.set(c.y,[]);rows.get(c.y).push(c);}
  for(const row of rows.values()){
   const last=row[row.length-1];measure.font=font(last.size,last.bold,last.italic);
   const shift=x+width-(last.x+measure.measureText(last.value).width);
   row.forEach(c=>c.x+=shift);
  }
 }
 return bottom;
}
function decoration(y){if(!state.texture)return;if(state.theme==='notes'){rect(63,y-12,105,25,state.accent+'35');rect(69,y-14,6,29,state.paper+'66');commands.push({kind:'clip',x:W-113,y:y+5,w:16,h:52,color:state.accent});}else if(state.theme==='classic'){line(280,y,135,state.accent+'70');text('❦',450,y-16,25,state.accent,{align:'center',family:'Georgia, serif'});line(485,y,135,state.accent+'70');}}
function header(){text(String(state.year||'2026'),450,55,75,state.accent,{align:'center',family:'Georgia, serif',italic:state.theme==='classic'});let y=155;measure.font=font(40);const title=state.title||'文手年终总结';if(measure.measureText(title).width<740){text(title,450,y,40,state.ink,{align:'center'});y+=65;}else{y=plainFlow(title,95,y,710,36,state.ink)+22;}if(state.subtitle){for(const paragraph of state.subtitle.split('\n')){measure.font=font(18);if(measure.measureText(paragraph).width<=700){text(paragraph,450,y,18,state.ink+'b3',{align:'center'});y+=33;}else y=plainFlow(paragraph,100,y,700,18,state.ink+'b3');}y+=15;}if(state.author){text('文 / '+state.author,450,y,16,state.accent,{align:'center'});y+=36;}decoration(y+17);return y+65;}
function drawEntry(entry,x,y,width){const start=y;const padding=state.separator==='notes'?25:4;const bgIndex=commands.length;if(state.separator==='notes')rect(x,y,width,0,state.theme==='book'?'#ffffff18':'#ffffff88');y+=padding;const runs=richRuns(entry.html);y=flow(runs,x+padding,y,width-padding*2,state.fontSize,state.ink,state.lineHeight,entry.firstLineIndent,entry.bodyAlignment);if(state.showTitles&&entry.showTitle&&entry.title){y+=10;y=plainFlow('——《'+entry.title+'》',x+padding,y,width-padding*2,Math.max(14,state.fontSize-6),state.accent,{lineHeight:1.7,align:'right'});}y+=padding;if(state.separator==='notes'){commands[bgIndex].h=y-start;line(x+width-70,start,48,state.accent+'40');}return y;}
function hasContent(e){return !!(plain(e.html).trim()||(state.showTitles&&e.showTitle&&e.title));}
function layoutMonthly(y,onlyMonth=null){state.monthly.forEach((entries,i)=>{if(onlyMonth!==null&&(Array.isArray(onlyMonth)?!onlyMonth.includes(i):i!==onlyMonth))return;const filled=entries.filter(hasContent);if(state.hideEmpty&&!filled.length)return;const align=state.alignment==='alternate'?(i%2?'right':'left'):state.alignment;const x=align==='right'?815:align==='center'?450:85;const label=MONTHS[i];text(String(i+1).padStart(2,'0'),x,y,15,state.accent,{align,family:'Georgia, serif'});text(label,x,y+27,32,state.ink,{align});text(EN_MONTHS[i],x,y+74,20,state.accent,{align,italic:true,family:'"Snell Roundhand", "Segoe Script", cursive'});if(state.texture&&state.theme==='notes'){const tapeX=align==='right'?725:align==='center'?405:75;rect(tapeX,y+27,95,17,state.accent+'18');}y+=116;if(filled.length){filled.forEach((entry,j)=>{y=drawEntry(entry,85,y,730);if(j<filled.length-1){if(state.separator!=='notes')line(89,y+14,722,state.accent+'60',state.separator==='dashed');y+=27;}});}else{y+=48;}y+=62;});return y;}
function layoutKeywords(y){const cols=state.keywordLayout==='column'?1:2;const gap=28,startX=83,widths=(734-gap*(cols-1))/cols;for(let row=0;row<Math.ceil(state.keywords.length/cols);row++){const bottoms=[];for(let col=0;col<cols;col++){const i=row*cols+col;if(i>=state.keywords.length)break;const x=startX+col*(widths+gap);let cy=y;const border=commands.length;rect(x,cy,widths,0,state.theme==='notes'?'#ffffff60':state.accent+'08');cy=plainFlow(state.keywords[i]||'未命名',x+24,cy+27,widths-48,34,state.accent,{lineHeight:1.45});line(x+24,cy+12,widths-48,state.accent+'50');cy+=40;const entries=state.keywordEntries[i].filter(hasContent);if(!entries.length){cy+=40;}entries.forEach((entry,j)=>{cy=drawEntry(entry,x+16,cy,widths-32);if(j<entries.length-1){if(state.separator!=='notes')line(x+24,cy+12,widths-48,state.accent+'50',state.separator==='dashed');cy+=25;}});cy=Math.max(cy+30,y+250);commands[border].h=cy-y;bottoms.push({bottom:cy,border});}const bottom=Math.max(...bottoms.map(x=>x.bottom));bottoms.forEach(x=>commands[x.border].h=bottom-y);y=bottom+gap;}return y+30;}
function buildLayout(){commands=[];let y=header();y=MODES[state.mode].layout(y);pageHeight=Math.ceil(y+30);return {width:W,height:pageHeight};}
function paint(ctx,offset,height,scale=1){ctx.scale(scale,scale);ctx.fillStyle=state.paper;ctx.fillRect(0,0,W,height);ctx.translate(0,-offset);if(state.texture){ctx.save();if(state.theme==='notes'){ctx.strokeStyle=state.accent+'0d';ctx.lineWidth=.6;for(let x=0;x<W;x+=24){ctx.beginPath();ctx.moveTo(x,offset);ctx.lineTo(x,offset+height);ctx.stroke();}for(let y=Math.floor(offset/24)*24;y<offset+height;y+=24){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}}else if(state.theme==='book'){ctx.fillStyle=state.ink+'0b';// Deterministic grain; coordinates remain identical across slice boundaries.
for(let y=Math.floor(offset/5)*5;y<offset+height;y+=5)for(let x=0;x<W;x+=7){const n=((x*173+y*37)%101)/101;ctx.fillRect(x+n*4,y+n*3,.6+n,.5+n);}ctx.save();ctx.globalAlpha=.035;ctx.fillStyle=state.ink;ctx.font=font(17);ctx.translate(W,0);ctx.scale(-1,1);for(let y=Math.floor(offset/41)*41;y<offset+height;y+=41)ctx.fillText(sectionEntries().flat().map(e=>plain(e.html)).join(' ').slice(0,45),70,y);ctx.restore();}ctx.restore();}for(const c of commands){if(c.y+c.h<offset-60||c.y>offset+height+60)continue;ctx.save();ctx.fillStyle=c.color;ctx.strokeStyle=c.color;if(c.kind==='rect')ctx.fillRect(c.x,c.y,c.w,c.h);else if(c.kind==='line'){ctx.lineWidth=1;if(c.dashed)ctx.setLineDash([5,6]);ctx.beginPath();ctx.moveTo(c.x,c.y);ctx.lineTo(c.x+c.w,c.y);ctx.stroke();}else if(c.kind==='clip'){ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(c.x,c.y,c.w,c.h,8);ctx.stroke();ctx.beginPath();ctx.roundRect(c.x+4,c.y+3,c.w-7,c.h-12,5);ctx.stroke();}else{ctx.font=font(c.size,c.bold,c.italic,c.family||FONTS[state.font]);ctx.textBaseline='top';ctx.textAlign=c.align||'left';ctx.fillText(c.value,c.x,c.y);if(c.underline){const width=ctx.measureText(c.value).width;ctx.fillRect(c.x,c.y+c.size+3,width,1);}}ctx.restore();}}
function renderPreview(){if(state.font==='huiwen'&&!huiwenReady){if(!huiwenFailed)ensureHuiwen().then(renderPreview).catch(()=>toast('汇文明朝加载失败，请导入本地字体。'));return;}try{buildLayout();const fragment=document.createDocumentFragment();const scale=.7;for(let offset=0;offset<pageHeight;offset+=1800){const h=Math.min(1800,pageHeight-offset);const canvas=document.createElement('canvas');canvas.width=Math.round(W*scale);canvas.height=Math.round(h*scale);paint(canvas.getContext('2d'),offset,h,scale);fragment.append(canvas);}$('preview').replaceChildren(fragment);const count=sectionEntries().flat().reduce((n,e)=>n+plain(e.html).replace(/\s/g,'').length,0);$('word-count').textContent=count.toLocaleString()+' 字 · '+(state.mode==='monthly'?'十二个月':state.keywords.length+'个关键词');$('preview').setAttribute('aria-label',`${state.year}年 ${state.title}。${sectionNames().map((label,i)=>label+'：'+sectionEntries()[i].map(e=>plain(e.html)+(e.title?'《'+e.title+'》':'')).join('；')).join('。')}`);}catch(err){toast('预览生成失败：'+err.message);}}
function canvasBlob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('浏览器无法生成图片，请降低清晰度。')),'image/png'));}
// Export whole semantic sections instead of slicing through text at fixed pixel offsets.
function exportPlan(byMonth){
 const selected=Array.isArray(byMonth)?[...new Set(byMonth)].filter(i=>Number.isInteger(i)&&i>=0&&i<12).sort((a,b)=>a-b):null;
 if(selected&&state.mode!=='monthly')throw Error('自选月份导出仅适用于按月总结。');
 if(selected&&!selected.length)throw Error('请至少选择一个月份。');
 const preferred=Number(state.quality);
 buildLayout();
 const tooLong=pageHeight*preferred>16000||W*pageHeight*preferred*preferred>24000000;
 const automatic=!byMonth&&tooLong&&state.mode==='monthly';
 const grouped=state.mode==='monthly'&&(byMonth||automatic);
 const pages=[];
 if(selected){
  const visible=selected.filter(i=>!state.hideEmpty||state.monthly[i].some(hasContent));
  if(!visible.length)throw Error('所选月份均为空，请填写内容或关闭“隐藏空白月份”。');
  commands=[];
  const height=Math.ceil(layoutMonthly(header(),visible)+30);
  const consecutive=visible.every((n,i)=>i===0||n===visible[i-1]+1);
  const label=consecutive&&visible.length>1?`${visible[0]+1}-${visible[visible.length-1]+1}月`:visible.map(i=>i+1).join('、')+'月';
  pages.push({label,height,commands:[...commands]});
 }else if(grouped){
  state.monthly.forEach((entries,i)=>{
   if(state.hideEmpty&&!entries.some(hasContent))return;
   commands=[];
   const height=Math.ceil(layoutMonthly(header(),i)+30);
   pages.push({label:MONTHS[i],height,commands:[...commands]});
  });
 }else{
  pages.push({label:state.mode==='keywords'?'关键词总结':'长图',height:pageHeight,commands:[...commands]});
 }
 if(!pages.length)throw Error('没有可导出的月份，请填写内容或关闭“隐藏空白月份”。');
 for(const page of pages){
  page.scale=Math.min(preferred,16000/page.height,Math.sqrt(24000000/(W*page.height)));
  page.widthPx=Math.max(1,Math.floor(W*page.scale));
  page.scale=page.widthPx/W;
  page.heightPx=Math.max(1,Math.ceil(page.height*page.scale));
 }
 return {pages,automatic,grouped};
}
async function exportImages(byMonth){
 const buttons=[...document.querySelectorAll('button,input,select,textarea')];
 const previousDisabled=buttons.map(b=>b.disabled);
 buttons.forEach(b=>b.disabled=true);
 const editors=[...document.querySelectorAll('[contenteditable=true]')];
 editors.forEach(e=>e.contentEditable='false');
 $('export-status').textContent='正在排版，请稍候…';
 if(!Array.isArray(byMonth)){exportURLs.forEach(URL.revokeObjectURL);exportURLs=[];$('downloads').replaceChildren();}
 try{
  await ensureSelectedFont();clearTimeout(drawTimer);
  const plan=exportPlan(byMonth);
  const reduced=plan.pages.some(p=>p.scale<Number(state.quality)-.001);
  for(let i=0;i<plan.pages.length;i++){
   const page=plan.pages[i];
   $('export-status').textContent=`正在生成 ${page.label}（${i+1} / ${plan.pages.length}）…`;
   await new Promise(requestAnimationFrame);
   const canvas=document.createElement('canvas');
   try{
    canvas.width=page.widthPx;canvas.height=page.heightPx;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('图片画布不可用，请降低清晰度后重试。');
    commands=page.commands;
    paint(ctx,0,page.height,page.scale);
    const blob=await canvasBlob(canvas);
    const url=URL.createObjectURL(blob);exportURLs.push(url);
    const name=`文手年终总结-${state.year}-${page.label}.png`;
    const wrap=document.createElement('div');
    const img=document.createElement('img');img.src=url;img.alt=name;img.loading='lazy';
    const a=document.createElement('a');a.href=url;a.download=name;
    a.textContent=`保存${page.label} · ${page.widthPx} × ${page.heightPx}`;
    const open=document.createElement('a');open.href=url;open.target='_blank';open.rel='noopener';
    open.textContent='打开图片（手机可长按保存）';
    wrap.append(img,a,open);$('downloads').append(wrap);
   }finally{canvas.width=1;canvas.height=1;}
  }
  $('export-status').textContent=(plan.automatic?'整张长图超出尺寸限制，已自动按月份分图。':'')+
   `已生成 ${plan.pages.length} 张 PNG，内容完整保留，不按固定比例裁切。`+
   (reduced?'部分图片过长，已等比例降低分辨率；可减少每张图的月份以提高文字清晰度。':'')+'请逐张保存。';
 }catch(err){$('export-status').textContent=err.message;}
 finally{
  buildLayout();
  buttons.forEach((b,i)=>b.disabled=previousDisabled[i]);
  editors.forEach(e=>e.contentEditable='true');
 }
}
function renderExportMonths(){
 $('export-month-card').hidden=state.mode!=='monthly';
 $('export-month-picker').replaceChildren(...MONTHS.map((name,i)=>{
  const label=document.createElement('label');label.className='check';
  const input=document.createElement('input');input.type='checkbox';input.checked=exportMonths.has(i);
  input.onchange=()=>{if(input.checked)exportMonths.add(i);else exportMonths.delete(i);$('export-selected').disabled=!exportMonths.size;};
  label.append(input,document.createTextNode(name));return label;
 }));
 $('export-selected').disabled=!exportMonths.size;
}
document.querySelectorAll('[data-export-months]').forEach(button=>button.onclick=()=>{
 const type=button.dataset.exportMonths;
 exportMonths=new Set(type==='first'?[0,1,2,3,4,5]:type==='second'?[6,7,8,9,10,11]:type==='all'?Array.from({length:12},(_,i)=>i):[]);
 renderExportMonths();
});
$('export-selected').onclick=()=>exportImages([...exportMonths]);
$('export-long').onclick=()=>exportImages(false);$('export-slices').onclick=()=>exportImages(true);
window.addEventListener('pagehide',()=>{clearTimeout(saveTimer);save();});setupControls();renderEditor();renderPreview();

