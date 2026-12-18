import test from 'node:test';
import assert from 'node:assert/strict';
import {samples,limits} from '../web/config.mjs';
import {example,totals,cents,select,deadlines,validate,backup,restore,calendar,days,shift,blank} from '../web/model.mjs';
const base='2026-12-30';
const items=example(base);
const first=items[0];

test('expandable example, overlapping actions and separate filters',()=>{
  const expanded=example(base,[...samples,{...samples[0],name:'Extra',warranty:1,status:'decide'}]);
  assert.equal(expanded.length,samples.length+1);
  assert.equal(new Set(expanded.map(i=>i.id)).size,expanded.length);
  assert.deepEqual(totals(expanded,base),{pending:7450,unknown:0,soon:2,overdue:1});
  assert.equal(select(expanded,'attention','',base).length,3);
  assert.equal(select(expanded,'waiting','SHIPPING',base)[0].name,'Desk lamp');
  assert.equal(select(expanded,'return','',base)[0].name,'Extra');
  assert.equal(select(expanded,'warranty','',base).length,2);
  assert.equal(select(expanded,'done','',base).length,1);
});

test('date-only arithmetic covers leap days and overnight clock changes',()=>{
  assert.equal(shift('2028-02-28',1),'2028-02-29');
  assert.equal(days('2026-03-09','2026-03-08'),1);
  assert.equal(shift('2026-12-31',1),'2027-01-01');
  for (const returns of ['2026-02-30','2025-02-29','2025-01-01','2026-0-01','2026-13-01']) {
    assert.throws(()=>validate({...first,returns}));
  }
  const r={...first,returns:base};
  assert.equal(totals([r],base).soon,1);
  assert.equal(totals([r],base).overdue,0);
});
test('money uses whole cents, missing amounts remain unknown',()=>{
  assert.equal(cents('000123.4'),12340);
  assert.equal(cents('0.10')+cents('0.20'),30);
  for(const invalid of ['NaN','1.245','12e2','-1.00','20,00','', '100000000'])assert.throws(()=>cents(invalid));
  const r={...first,status:'waiting'};
  assert.deepEqual(totals([r],base),{pending:0,unknown:1,soon:0,overdue:0});
  assert.equal(totals([{...r,status:'received',refund:'20'}],base).pending,0);
});
test('status changes hide inactive dates without deleting them',()=>{
  const record={...first,warranty:'2027-01-20',promised:'2027-01-12'};
  for (const [status,dates] of Object.entries({decide:['returns','warranty'],send:['returns'],kept:['warranty'],waiting:['promised'],received:[],closed:[]})) {
    assert.deepEqual(deadlines({...record,status}).map(d=>d.key),dates);
  }
  assert.equal(deadlines(blank('new',base)).length,0);
});
test('backups round trip, retain notes and reject malformed records',()=>{
  const list=[{...first,notes:'First line\nSecond line',url:'https://example.org/returns'}];
  assert.deepEqual(restore(backup(list)),list);
  assert.throws(()=>restore('[]'));
  assert.throws(()=>restore('invalid'));
  assert.throws(()=>restore(backup([...list,...list])));
  for(const invalid of [{status:'constructor'},{url:'javascript:alert(1)'},{url:'https://a:b@localhost/'},
    {id:'a\nfoo'},{name:'bad\nDTEND:20260221'},{receipt:'data:image/svg+xml,<svg>'},{name:' '},{store:123}]) {
    assert.throws(()=>restore(backup([{...first,...invalid}])));
  }
  assert.throws(()=>backup(Array(limits.items+1).fill(first)));
});
test('calendar exports active dates once, folds UTF-8 and omits other private fields',()=>{
  const name='Café, x; y\\z '+ '💻'.repeat(60);
  const events=calendar([{...first,name},...items.slice(1)],new Date('2026-12-30T09:00:00Z'));
  const unfolded=events.replaceAll('\r\n ','');
  assert.equal(events.split('BEGIN:VEVENT').length-1,3);
  assert.match(events,/DTSTAMP:20261230T090000Z/);
  assert.match(events,/DTSTART;VALUE=DATE:20270101/);
  assert.ok(unfolded.includes('Café\\, x\\; y\\\\z '+'💻'.repeat(60)));
  assert.ok(events.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  assert.ok(!events.includes('Alder Sporting Goods')&&!events.includes('74.50')&&!events.includes('receipt until'));
  assert.ok(events.endsWith('END:VCALENDAR\r\n'));
  assert.deepEqual(events.match(/^UID:.*$/gm),calendar(items).match(/^UID:.*$/gm));
});
