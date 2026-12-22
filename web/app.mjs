import {mountCheck} from './check.mjs';
import {limits} from './config.mjs';
import {today, days, money, cents, blank, example, validate, totals, select, statuses, deadlines,
  finished, backup, restore, calendar, storageKey, offerText} from './model.mjs';

const $=id=>document.getElementById(id);
const form=$('entry');
let purchases=[], demo=example(today()), examples=true, saved=null, dirty=false, edit=null;
let noticeTimer;
function notify(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent=message;
  $('notice').hidden=false;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,6500);
}
function download(contents,mime,name) {
  const url=URL.createObjectURL(new Blob([contents],{type:mime}));
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function dateText(date,format={month:'short',day:'numeric',year:'numeric'}) {
  return new Intl.DateTimeFormat('en-CA',{...format,timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
}
function relative(date,base) {
  const delta=days(date,base);
  if(delta===0) return 'Today';
  if(delta===1) return 'Tomorrow';
  if(delta<0) return -delta+' day'+(delta===-1?'':'s')+' past';
  return delta<=limits.soon ? 'In '+delta+' days' : dateText(date);
}

function itemView(item,base) {
  const node=$('record').content.firstElementChild.cloneNode(true);
  const find=selector=>node.querySelector(selector);
  const active=deadlines(item);
  const due=active[0];
  node.classList.toggle('done',finished(item));
  if(due) {
    node.classList.toggle('late',due.date<base);
    find('.date span').textContent=dateText(due.date,{month:'short'});
    find('.date b').textContent=Number(due.date.slice(-2));
    find('.next b').textContent=relative(due.date,base);
    find('.next span').textContent=due.label;
  } else {
    find('.date b').textContent=finished(item)?'✓':'–';
    find('.next b').textContent=finished(item)?'Settled':'No date set';
  }
  find('.identity strong').textContent=item.name;
  find('.store').textContent=item.store;
  find('.stage').textContent=statuses[item.status]+(item.status==='waiting'&&item.refund?' · '+money(cents(item.refund)):'');
  const facts=['Purchased '+dateText(item.purchased)];
  if(item.price) facts.push('Price '+money(cents(item.price)));
  if(item.refund) facts.push('Refund '+money(cents(item.refund)));
  facts.push(...active.map(d=>d.label+' '+dateText(d.date)));
  find('.purchase').textContent=facts.join(' · ');
  const offer=find('.offer-result');
  const channel={store:'In store',online:'Online',marketplace:'Marketplace',other:'Other channel'};
  offer.textContent=[item.sku&&'SKU '+item.sku,channel[item.channel],item.currentPrice&&'New price '+money(cents(item.currentPrice)),offerText(item)].filter(Boolean).join(' · ');
  offer.hidden=!offer.textContent;
  find('.notes').textContent=item.notes;
  find('.policy').hidden=!item.url;
  if(item.url) {
    find('.policy').href=item.url;
    find('.policy').textContent='Policy at '+new URL(item.url).hostname+' ↗';
  }
  find('.receipt').hidden=!item.receipt;
  if(item.receipt) find('.receipt').href=item.receipt;
  find('.compare').onclick=()=>checker.open(item,examples);
  find('.edit').onclick=()=>openItem(item);
  return node;
}
function clearFilter() {
  $('query').value='';
  $('filter').value='all';
}
function all(){return examples?demo:purchases}
function draw(){
  const base=today(), list=all(), state=totals(list,base);
  const matches=select(list,$('filter').value,$('query').value,base);
  $('example').hidden=!examples;
  $('pending').textContent=money(state.pending);
  $('unknown').textContent=state.unknown?'Plus '+state.unknown+' unspecified':'';
  $('soon').textContent=state.soon;
  $('dueLabel').textContent='Due within '+limits.soon+' days';
  $('overdue').textContent=state.overdue;
  $('items').replaceChildren(...matches.map(i=>itemView(i,base)));
  $('empty').hidden=matches.length>0;
  $('emptyText').textContent=list.length?'No items match these filters.':'Add your first purchase or restore a backup.';
  $('reset').hidden=!list.length;
  $('count').textContent=matches.length+' of '+list.length+' · '+dateText(base);
  $('saveState').textContent=examples?'Examples are separate and reset on reload.':
    saved===null?'Tab only. Reloading or closing loses entries unless you back up or enable saving.':
    'Saving automatically in this browser. Make a backup before switching devices.';
  $('storeToggle').hidden=examples;
  $('storeToggle').textContent=saved===null?'Save in this browser':'Stop saving & remove local copy';
  $('erase').hidden=examples||(!list.length&&saved===null);
  $('backup').disabled=!list.length;
  $('backup').textContent=examples?'Demo backup':'Back up';
  const count=list.reduce((n,i)=>n+deadlines(i).length,0);
  $('ics').disabled=count===0;
  $('icalInfo').textContent=count+' active date'+(count===1?'':'s')+' across the '+(examples?'example ':'')+'ledger, including past dates. Filters do not change the export.';
}
function writeLocal(next) {
  // Avoid silently overwriting a backup restored by another tab.
  try {
    if(localStorage.getItem(storageKey)!==saved) {
      alert('The saved ledger differs from this tab. Back up your changes, then reload to review the saved copy.');
      return false;
    }
    if(next===null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey,next);
  } catch {
    alert('Could not change browser storage. It may be blocked or full. Keep a backup and try removing a photo.');
    return false;
  }
  saved=next;
  return true;
}
function replace(list) {
  const file=backup(list);
  let problem=false;
  if(saved!==null&&!writeLocal(file)) {
    saved=null;
    problem=true;
  }
  examples=false;
  purchases=list;
  dirty=saved===null&&list.length>0;
  clearFilter();
  draw();
  if(problem) alert('Your new version is in this tab only. Download a backup before you leave. An earlier version may remain saved.');
}
function openItem(item) {
  form.reset();
  const record=item||blank(crypto.randomUUID(),today());
  edit={record,isNew:!item,sample:examples&&!!item,receipt:record.receipt};
  $('title').textContent=edit.sample?'Edit example':item?'Edit purchase':'Add purchase';
  $('scope').textContent=edit.sample?'Changes to examples reset on reload.':saved===null?
    'Tab only until you turn on browser saving or download a backup.':'Changes save to this browser.';
  for(const [key,value] of Object.entries(record)) {
    if(form.elements.namedItem(key)) form.elements.namedItem(key).value=value;
  }
  $('quickMatch').hidden=!!record.sheet;
  $('remove').hidden=!item;
  $('formError').textContent='';
  $('storedPhoto').hidden=!record.receipt;
  $('photoLink').href=record.receipt||'#';
  updateHints();
  previewOffer();
  $('modal').showModal();
  $('modal').scrollTop=0;
}
function previewOffer(){
  try{
    const values=Object.fromEntries(['price','currentPrice','match'].map(k=>[k,form.elements.namedItem(k).value.trim()]));
    $('offerPreview').textContent=edit?.record.sheet?
      'Use Compare price on the saved item to verify both offers.':offerText(values);
  }catch{$('offerPreview').textContent='Check both prices and use up to two decimal places.';}
}
form.addEventListener('input',previewOffer);
function updateHints(){
  $('activeHelp').textContent={
    decide:'Return, price check and warranty dates are active. Use the seller’s dates.',
    send:'Only Return by is active. Enter the shipping or drop-off deadline.',
    waiting:'Only Check refund is active. Enter a promised credit date or the day to follow up.',
    kept:'Price checks and the warranty date are active.',
    closed:'Closed entries have no active dates.',
    received:'Received refunds leave the pending total. All dates retire.'
  }[$('status').value];
}
async function receiptPhoto(file) {
  if(file.size>limits.photoBytes||!['image/jpeg','image/webp','image/png'].includes(file.type))
    throw Error('Use a JPEG, PNG or WebP within the size limit.');
  let image;
  try {image=await createImageBitmap(file)}
  catch {throw Error('This photo could not be read. Choose another image.')}
  const scale=Math.min(1,limits.previewWidth/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));
  canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg',0.85);
}
$('photoHint').textContent='JPEG, PNG or WebP up to '+limits.photoBytes/1e6+' MB. We keep a smaller JPEG copy. Retain the original and cover private details first.';
for(const [value,title] of Object.entries(statuses)) $('status').add(new Option(title,value));
$('status').onchange=updateHints;
$('detach').onclick=()=>{edit.receipt='';$('storedPhoto').hidden=true;$('photo').value=''};
$('add').onclick=()=>openItem();
$('close').onclick=$('cancel').onclick=()=>$('modal').close();
$('modal').addEventListener('close',()=>{edit=null;form.reset();$('photoLink').removeAttribute('href')});
form.onsubmit=async event=>{
  event.preventDefault();
  const current=edit;
  const fields=Object.fromEntries(new FormData(form));
  const photo=$('photo').files[0];
  $('apply').disabled=true;
  try {
    const receipt=photo?await receiptPhoto(photo):current.receipt;
    if(edit!==current) return;
    const record={...current.record,...fields,receipt};
    if(record.sheet && ['sku','store','channel','url','purchased','name','price','currentPrice'].some(key=>current.record[key]!==record[key])){
      record.policyRead='';
      record.basis='';
    }
    const item=validate(record);
    const prev=current.sample?demo:purchases;
    const list=current.isNew?[item,...prev]:prev.map(i=>i.id===item.id?item:i);
    if(current.sample) {
      backup(list);
      demo=list;
      draw();
    } else replace(list);
    $('modal').close();
    notify(current.sample?'Example updated.':saved===null?'Entry saved in this tab. Back up before leaving.':'Saved in this browser.');
  } catch(err) {
    $('formError').textContent=err.message;
    $('formError').scrollIntoView({block:'center'});
  } finally { $('apply').disabled=false }
};
$('remove').onclick=()=>{
  if(!confirm('Delete this entry and any attached receipt from this ledger?')) return;
  const list=all().filter(i=>i.id!==edit.record.id);
  if(edit.sample){demo=list;draw()} else replace(list);
  $('modal').close();
};
$('storeToggle').onclick=()=>{
  const enable=saved===null;
  if(!confirm(enable?'Save this ledger, including notes and photos, unencrypted in this browser? Other users of this browser profile and scripts on coolcode.ca could read it.':
    'Remove this browser’s saved copy and keep the entries in this tab only?')) return;
  if(writeLocal(enable?backup(purchases):null)) {
    dirty=!enable&&purchases.length>0;
    draw();
  }
};
$('erase').onclick=()=>{
  if(!confirm('Clear every entry in this tab and remove its saved browser copy, if any? Backups on disk stay intact.')) return;
  if(saved!==null&&!writeLocal(null)) return;
  replace([]);
};
$('ics').onclick=()=>download(calendar(all()),'text/calendar;charset=utf-8','return-ledger'+(examples?'-example':'')+'.ics');
$('backup').onclick=()=>download(backup(all()),'application/json','return-ledger'+(examples?'-example':'')+'-'+today()+'.json');
$('restore').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];
  $('file').value='';
  if(!file)return;
  try {
    if(file.size>limits.backupBytes)throw Error('File exceeds '+limits.backupBytes/1e6+' MB.');
    const list=restore(await file.text());
    if(confirm('Restore '+list.length+' entries? This replaces the current ledger'+(saved!==null?' and its saved copy':'')+'. Only use a backup you trust.'))replace(list);
  } catch(err) {alert('No changes made. '+err.message)}
};
$('new').onclick=()=>replace([]);
$('reset').onclick=()=>{clearFilter();draw()};
$('query').oninput=draw;
$('filter').onchange=draw;
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
window.addEventListener('storage',e=>{
  if((e.key===storageKey||e.key===null)&&e.newValue!==saved)
    notify('The saved copy changed outside this tab. Back up any edits before reloading.');
});
try {
  const stored=localStorage.getItem(storageKey);
  if(stored!==null){purchases=restore(stored);saved=stored;examples=false}
} catch {notify('Saved data could not be opened. Nothing was overwritten. Restore a backup or use this tab only.')}
const checker=mountCheck({
  download,isSaving:()=>saved!==null,
  save(item,mode){
    const list=mode==='demo'?demo:purchases;
    const next=mode==='new'?[item,...list]:list.map(i=>i.id===item.id?item:i);
    if(mode==='demo'){backup(next);demo=next;draw()}
    else replace(next);
    notify(mode==='demo'?'Example updated.':saved===null?'Comparison saved in this tab. Back up before leaving.':'Comparison saved in this browser.');
  }
});
let base=today();
setInterval(()=>{if(today()!==base){base=today();draw();checker.refresh()}},60000);
draw();
