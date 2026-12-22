import {limits, samples} from './config.mjs';

export const storageKey = 'coolcode:returnledger:records-v1';
export const statuses = {
  decide:'Deciding', send:'To send back', waiting:'Awaiting refund',
  kept:'Keeping', received:'Refund received', closed:'Closed'
};
export const dateLabels = {returns:'Return by', promised:'Check refund', warranty:'Warranty ends',review:'Check price'};
const day = 86400000;
export function today(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
}
export function shift(date, delta) {
  return new Date(Date.parse(date) + delta*day).toISOString().slice(0,10);
}
export const days = (date, base) => (Date.parse(date) - Date.parse(base))/day;
export const money = cents => new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(cents/100);
export function cents(value) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) throw Error('Enter a Canadian dollar amount with up to eight digits and two decimals.');
  const [units, fraction=''] = value.split('.');
  return Number(units)*100 + Number(fraction.padEnd(2,'0'));
}

// Extra fields are optional in every earlier v1 backup.
export const offerFields = {sheet:3,offerStore:100,offerSku:70,offerChannel:20,seen:10,cutoff:10,
  basis:3,policyRead:3,evidence:160,terms:240};
const dateFields = {...dateLabels, seen:'Offer date',cutoff:'Price adjustment cutoff'};
export const channels={store:'In store',online:'Online',marketplace:'Marketplace',other:'Other'};
export function validate(input) {
  const record = {};
  for(const [key,max] of Object.entries({id:64,name:100,store:100,status:12,purchased:10,returns:10,promised:10,
    review:10,currentPrice:11,sku:70,channel:20,match:12,warranty:10,price:11,refund:11,url:1000,notes:3000,receipt:4000000,...offerFields})) {
    const optional=Object.hasOwn(offerFields,key) || ['review','currentPrice','sku','channel','match'].includes(key);
    const t=optional && input?.[key]===undefined ? '' : input?.[key];
    if(typeof t!=='string' || t.length>max || /[\x00-\x08\x0B-\x1F\x7F]/.test(t) ||
       (key!=='notes' && /[\t\n]/.test(t))) throw Error('Invalid or missing field — '+key+'.');
    record[key]=t.trim();
  }
  const r=record;
  if(!/^[a-zA-Z0-9-]+$/.test(r.id) || !Object.hasOwn(statuses,r.status)) throw Error('Invalid item ID or status.');
  if(!r.name || !r.store) throw Error('Give the item and store a name.');
  if(!r.purchased) throw Error('Choose a purchase date.');
  for(const key of ['purchased',...Object.keys(dateFields)]) {
    const value=r[key];
    if(value && (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value) || !Number.isFinite(Date.parse(value)) || shift(value,0)!==value))
      throw Error('Use a real calendar date and a four-digit year.');
    if(value && value<r.purchased) throw Error(dateFields[key]+' cannot be before the purchase date.');
  }
  if(r.price) cents(r.price);
  if(r.refund) cents(r.refund);
  if(r.currentPrice)cents(r.currentPrice);
  for (const key of ['sheet','basis','policyRead']) {
    if(!['','yes'].includes(r[key])) throw Error('Invalid comparison flag.');
  }
  if([r.channel,r.offerChannel].some(c=>c && !Object.hasOwn(channels,c)) ||
     !['','same','different'].includes(r.match))throw Error('Check the purchase channel and offer match.');
  if(r.sheet)r.match=matchState(r).match;
  if(r.url) {
    const link=URL.canParse(r.url) && new URL(r.url);
    if(!link || link.protocol!=='https:' || link.username || link.password || !/^https:\/\//i.test(r.url))
      throw Error('Use a full HTTPS policy link without a login.');
  }
  if(r.receipt && (!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(r.receipt) ||
     r.receipt.split(',')[1].length%4)) throw Error('Invalid receipt photo.');
  return r;
}

export function blank(id, base) {
  return {...Object.fromEntries(Object.keys(offerFields).map(k=>[k,''])),id,name:'',store:'',status:'decide',purchased:base,price:'',refund:'',url:'',returns:'',promised:'',warranty:'',review:'',currentPrice:'',sku:'',channel:'',match:'',notes:'',receipt:''};
}
export function example(base,list=samples) {
  return list.map((sample,i)=>{
    const r={...blank('example-'+i,base),...sample};
    for(const k of ['purchased', ...Object.keys(dateFields)]) if(typeof r[k]==='number') r[k]=shift(base,r[k]);
    return validate(r);
  });
}
export const finished = item => ['closed','received'].includes(item.status);
export function deadlines(item) {
  const keys={decide:['returns','warranty','review'],send:['returns'],waiting:['promised'],kept:['warranty','review'],closed:[],received:[]};
  return keys[item.status].filter(k=>item[k]).map(k=>({key:k,date:item[k],label:dateLabels[k]})).sort((a,b)=>a.date.localeCompare(b.date));
}
export function totals(items,base) {
  let pending=0, unknown=0, soon=0, overdue=0;
  for(const i of items) {
    if(i.status==='waiting') {
      if(i.refund) pending+=cents(i.refund);
      else unknown++;
    }
    const first=deadlines(i)[0];
    if(!first) continue;
    const left=days(first.date,base);
    if(left<0) overdue++;
    else if(left<=limits.soon) soon++;
  }
  return {pending,unknown,soon,overdue};
}

export function select(items,filter,term,base) {
  const test=i=>{
    const next=deadlines(i)[0];
    switch(filter) {
      case 'attention':return next && days(next.date,base)<=limits.soon;
      case 'return':return ['decide','send'].includes(i.status);
      case 'waiting':return i.status==='waiting';
      case 'review':return deadlines(i).some(d=>d.key==='review');
      case 'warranty':return deadlines(i).some(d=>d.key==='warranty');
      case 'done':return finished(i);
      default:return true;
    }
  };
  const sortDate=i=>deadlines(i)[0]?.date || (finished(i)?'z':'y');
  return items.filter(i=>test(i) && [i.name,i.store,i.notes,i.sku,i.offerSku,i.offerStore,i.evidence,i.terms].join(' ').toLowerCase().includes(term.toLowerCase().trim()))
    .sort((a,b)=>sortDate(a).localeCompare(sortDate(b)) || b.purchased.localeCompare(a.purchased));
}

export function backup(items) {
  if(items.length>limits.items) throw Error('The ledger holds up to '+limits.items+' entries.');
  const text=JSON.stringify({format:'coolcode-returnledger',version:1,items});
  if(new TextEncoder().encode(text).length>limits.backupBytes) throw Error('Backup limit reached. Remove a receipt photo and try again.');
  return text;
}
export function restore(text) {
  if(new TextEncoder().encode(text).length>limits.backupBytes) throw Error('The file is too large for this ledger.');
  let data;
  try {data=JSON.parse(text)} catch {throw Error('Choose a Return Ledger JSON backup.')}
  if(data?.format!=='coolcode-returnledger' || data.version!==1 || !Array.isArray(data.items) || data.items.length>limits.items)
    throw Error('Unsupported backup. Choose a Return Ledger v1 JSON file.');
  const items=data.items.map(validate);
  if(new Set(items.map(item=>item.id)).size!==items.length) throw Error('Backup contains repeated item IDs.');
  return items;
}

// RFC 5545 content lines count bytes, including the continuation space.
function fold(line) {
  let result='', bytes=0;
  const enc=new TextEncoder();
  for(const ch of line) {
    const size=enc.encode(ch).length;
    if(bytes+size>75) { result+='\r\n '; bytes=1; }
    result+=ch;
    bytes+=size;
  }
  return result;
}
export function calendar(items,now=new Date()) {
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CoolCode.ca//Return Ledger//EN','CALSCALE:GREGORIAN'];
  const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  for(const i of items) {
    const title=i.name.replace(/[\\;,]/g,c=>'\\'+c);
    for(const d of deadlines(i)) {
      lines.push('BEGIN:VEVENT','UID:'+i.id+'-'+d.key+'@returnledger.coolcode.ca','DTSTAMP:'+stamp,
        'DTSTART;VALUE=DATE:'+d.date.replaceAll('-',''),'SUMMARY:'+d.label+' — '+title,
        'CLASS:PRIVATE','TRANSP:TRANSPARENT','END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n')+'\r\n';
}

export function matchState(item) {
  const pairs=[['Seller',item.store,item.offerStore],['Model or SKU',item.sku,item.offerSku],
    ['Channel',item.channel,item.offerChannel]];
  const rows=pairs.map(([label,left,right])=>({
    label, state:!left||!right?'Missing':left!==right?'Differs':label==='Channel'&&left==='other'?'Check':'Same'
  }));
  const match=rows.some(r=>r.state==='Differs')?'different':
    rows.every(r=>r.state==='Same')&&item.basis==='yes'?'same':'';
  return {rows,match};
}

// A review is a reminder. Only a supplied adjustment cutoff can put the request past its window.
export function compare(item,base=today()){
  const {rows,match}=matchState(item);
  const result=(headline,reason,amount=null)=>({rows,match,headline,reason,amount});
  if(match==='different')return result('Check the offer',
    rows.filter(r=>r.state==='Differs').map(r=>r.label+' differs.').join(' ')+' Confirm the details with the seller before comparing.');
  if(!item.price||!item.currentPrice)return result('Add both prices','Enter the price paid and the new price in Canadian dollars.');
  const difference=cents(item.price)-cents(item.currentPrice);
  if(match!=='same')return result('Confirm details','Match the seller, model and channel, then confirm the quantity and tax basis.');
  if(!item.purchased||!item.seen)return result('Add both dates','Enter the purchase date and the date you saw the offer.');
  if(item.seen<item.purchased||item.seen>base)return result('Check the dates','Use an offer seen between the purchase date and today.');
  if(difference<=0)return result('No price drop','The offer is at least as much as you paid.');
  if(item.cutoff&&item.cutoff<base)return result('Past the cutoff','The adjustment date you entered has passed. Ask the seller about your options.');
  if(item.policyRead!=='yes')return result('Check the policy','Verify the time limit, exclusions and offer conditions with your seller.');
  return result(money(difference),'Possible difference in CAD. The seller decides whether to issue a credit.',difference);
}

export function offerText(item){
  if(item.sheet){
    const result=compare(item);
    return result.headline+' · '+result.reason;
  }
  if(!item.currentPrice)return '';
  if(!item.price)return 'Add the original price to compare.';
  const difference=cents(item.price)-cents(item.currentPrice);
  if(item.match==='different')return 'The offers differ. Check the seller’s matching rules.';
  if(item.match!=='same')return 'Confirm the seller, item and purchase channel to compare.';
  return difference>0?'Possible difference '+money(difference)+' · Check the policy and deadline.':'No price drop on these figures.';
}
