import {priceSample} from './config.mjs';
import {today,days,blank,example,validate,compare,channels,calendar,cents,money} from './model.mjs';

const $=id=>document.getElementById(id);
const text=(tag,value,style)=>{
  const node=document.createElement(tag);
  node.textContent=value;
  if(style)node.className=style;
  return node;
};
const fields=Object.fromEntries([...document.querySelectorAll('[data-field]')].map(f=>[f.dataset.field,f]));
const baseUrl=new URL('./',import.meta.url);
const sheetUrl=new URL('./price-drop/',import.meta.url);

function printCopy(r,result,fiction){
  const paper=$('paperCopy');
  paper.replaceChildren(text('p','RETURN LEDGER   /   '+(fiction?'FICTIONAL EXAMPLE':'PRIVATE COPY')+'   /   '+today()),
    text('h2',r.name||'Price comparison'),text('p','Same-seller price comparison · CAD'));
  const table=document.createElement('table');
  for(const [i,values] of [
    ['Detail','Receipt','Offer'],
    ['Price',r.price&&money(cents(r.price)),r.currentPrice&&money(cents(r.currentPrice))],
    ['Seller',r.store,r.offerStore],['Model / SKU',r.sku,r.offerSku],
    ['Channel',channels[r.channel],channels[r.offerChannel]],['Date',r.purchased,r.seen]
  ].entries()){
    const row=table.insertRow();
    values.forEach((value,n)=>row.append(text(i&&n?'td':'th',value||'Not entered')));
  }
  paper.append(table,text('h3',result.headline),text('p',result.reason),
    text('p','Variant, quantity and costs '+(r.basis?'checked':'unconfirmed')+' · Seller terms '+(r.policyRead?'checked':'unconfirmed')),
    text('p','Adjustment cutoff · '+(r.cutoff||'Unknown')+'     /     Personal review · '+(r.review||'No date')),
    text('p','Evidence · '+(r.evidence||'Bring the offer and your receipt.')),
    text('p','Terms · '+(r.terms||'Verify with the seller.')),
    text('p','Policy site · '+(r.url?new URL(r.url).hostname:'Not entered')),
    text('h3','To ask the seller'),
    text('p','Could you confirm whether the new offer applies to this purchase and what proof you need?'),
    text('p','Prepared from manual entries with CoolCode.ca / Return Ledger. No approval or payment is implied.'));
}

export function mountCheck({save,download,isSaving}){
  let original,mode,changed=false;
  const sample=()=>example(today(),[priceSample])[0];
  const personal=()=>({...blank(crypto.randomUUID(),today()),seen:today()});
  for(const f of Object.values(fields)){
    f.autocomplete='off';
    if(f.type==='date'){ f.min='1000-01-01';f.max='9999-12-31' }
    if(f.tagName==='SELECT'){
      f.add(new Option('Unknown',''));
      for(const [key,label] of Object.entries(channels))f.add(new Option(label,key));
    }
  }
  const read=()=>({...original,sheet:'yes',...Object.fromEntries(Object.entries(fields).map(([k,f])=>
    [k,f.type==='checkbox'?(f.checked?'yes':''):f.value.trim()]))});
  function view(check){
    $('desk').hidden=check;
    $('pricePage').hidden=!check;
    history.replaceState(null,'',check?sheetUrl:baseUrl);
    document.title=check?'Check a price drop after purchase · Return Ledger · CoolCode':'Track returns, refunds, warranties and price changes · CoolCode';
    document.querySelector('link[rel="canonical"]')?.setAttribute('href',check?sheetUrl.href:baseUrl.href);
    document.querySelector(check?'#pricePage h1':'#desk h1').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function load(item,type){
    original=item;
    mode=type;
    changed=false;
    const sampleMode=type==='sample'||type==='demo';
    for(const [k,f] of Object.entries(fields)){
      if(f.type==='checkbox')f.checked=item[k]==='yes';
      else f.value=item[k]||'';
    }
    $('modeText').textContent=type==='sample'?'Fictional example · Try a different model or price.':
      type==='demo'?'Example from the ledger · Edits reset on reload.':
      type==='new'?'Your comparison · Nothing is saved until you choose Add to ledger.':
      'Reviewing a purchase · Your other ledger dates stay unchanged.';
    $('ownPrices').hidden=type==='new';
    $('tryMismatch').hidden=type!=='sample';
    $('tryMismatch').textContent='Different model';
    $('loadSample').hidden=type==='sample';
    $('keepSheet').hidden=type==='sample';
    $('keepSheet').textContent=type==='new'?'Add to ledger':'Update ledger entry';
    $('sheetNote').textContent=sampleMode?'The example stays separate from your purchases.':
      isSaving()?'Your ledger is set to save changes unencrypted in this browser.':'Your ledger is tab-only. Back it up before you leave.';
    refresh();
  }
  function refresh(){
    const r=read(), base=today();
    $('actionError').textContent='';
    const a=$('openTerms');
    a.hidden=true;
    a.removeAttribute('href');
    let valid=null;
    const invalidDate=Object.values(fields).some(f=>f.type==='date'&&!f.validity.valid);
    try{
      if(invalidDate)throw Error('Check your dates and use four-digit years.');
      valid=validate({...r,name:r.name||'Item',store:r.store||'Store'});
      if(valid.url){
        a.href=valid.url;
        a.textContent='Review policy at '+new URL(valid.url).hostname+' ↗';
        a.hidden=false;
      }
    }catch(e){$('actionError').textContent=e.message;}
    let result;
    try{result=compare(r,base)}catch{result=compare({...r,price:''},base)}
    if(!valid)result={...result,amount:null,headline:'Check the entry',reason:$('actionError').textContent};
    const amount=result.amount!==null;
    $('answer').textContent=result.headline;
    $('answer').toggleAttribute('data-money',amount);
    $('reason').textContent=result.reason;
    $('answerLabel').textContent=amount?'Possible difference · CAD':'Price review';
    $('matchRows').replaceChildren(...result.rows.map(({label,state},n)=>{
      const line=text('li',label,'matchLine');
      const stamp=text('span',state,'chip');
      stamp.dataset.state=state;
      line.append(stamp);
      fields[['offerStore','offerSku','offerChannel'][n]].toggleAttribute('data-alert',state==='Differs');
      return line;
    }));
    const active=['kept','decide'].includes(r.status);
    const left=r.cutoff?days(r.cutoff,base):null;
    const phrase=left===null?'No cutoff recorded':left<0?'Cutoff passed':left===0?'Cutoff today':left===1?'Cutoff tomorrow':left+' days to cutoff';
    let timing=active?r.review?'Review on '+r.review+'.':'Choose a review date for a reminder.':'Reminders are active only for Deciding or Keeping purchases.';
    if(active&&r.review){
      if(r.cutoff&&r.review>r.cutoff)timing+=' Your reminder is after the cutoff.';
      if(r.review<base)timing+=' Your reminder date has passed.';
    }
    $('timer').replaceChildren(text('b',valid?phrase:'Check your entries'),text('span',timing));
    $('reviewIcs').disabled=!valid||!active||!r.review||!r.name;
    $('paper').disabled=!valid;
    if(valid)printCopy(r,result,mode==='sample'||mode==='demo');
    else $('paperCopy').replaceChildren(text('p','Check the entries before printing.'));
    $('mobileAnswer').textContent=result.headline+' ↑';
  }
  const canDiscard=()=>!changed||confirm('Discard the unsaved comparison? Your ledger stays unchanged.');
  function change(key){
    if(['store','offerStore','sku','offerSku','channel','offerChannel','purchased','seen','url','cutoff','terms'].includes(key))
      fields.policyRead.checked=false;
    if(['sku','offerSku','name'].includes(key))fields.basis.checked=false;
    changed=mode!=='sample'&&mode!=='demo';
    refresh();
  }
  $('worksheet').addEventListener('input',e=>change(e.target.dataset.field));
  $('copyReceipt').onclick=()=>{
    for(const [target,source] of [['offerStore','store'],['offerSku','sku'],['offerChannel','channel']])
      fields[target].value=fields[source].value;
    change('offerSku');
  };
  $('tryMismatch').onclick=()=>{
    const same=fields.offerSku.value===fields.sku.value;
    fields.offerSku.value=fields.sku.value+(same?'-XL':'');
    $('tryMismatch').textContent=same?'Restore model':'Different model';
    refresh();
  };
  $('ownPrices').onclick=()=>{if(canDiscard()){load(personal(),'new');fields.name.focus()}};
  $('loadSample').onclick=()=>{if(canDiscard()){load(sample(),'sample');view(true)}};
  $('paper').onclick=()=>{refresh();if(!$('paper').disabled)window.print()};
  $('reviewIcs').onclick=()=>{
    refresh();
    if($('reviewIcs').disabled)return;
    const {id,name,review}=read();
    download(calendar([{id,name,review,status:'decide'}]),'text/calendar;charset=utf-8','price-review.ics');
  };
  $('keepSheet').onclick=()=>{
    if(mode==='sample')return;
    refresh();
    try{
      if($('paper').disabled)throw Error($('actionError').textContent);
      save(validate(read()),mode);
      changed=false;
      view(false);
      load(sample(),'sample');
    }catch(e){$('actionError').textContent=e.message;$('actionError').scrollIntoView({block:'center'})}
  };
  $('startCheck').href=sheetUrl.href;
  $('toDesk').href=baseUrl.href;
  const follow=(node,callback)=>node.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    callback();
  };
  follow($('startCheck'),()=>{load(sample(),'sample');view(true)});
  follow($('toDesk'),()=>{if(canDiscard()){view(false);load(sample(),'sample')}});
  $('mobileAnswer').onclick=()=>$('liveResult').focus();
  window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue=true}});
  load(sample(),'sample');
  return {open:(r,demo)=>{load(r,demo?'demo':'existing');view(true)},refresh};
}
