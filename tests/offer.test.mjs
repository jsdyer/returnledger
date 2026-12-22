import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,offerText,totals,calendar,select,restore,backup,validate} from '../web/model.mjs';
test('an optional price review survives backups and stays outside refunds',()=>{
 const p={...blank('a','2026-12-20'),store:'Demo',name:'Lamp',price:'229.99',currentPrice:'179.99',review:'2026-12-24',returns:'2026-12-30',match:'same',sku:'CHIP-3'};
 assert.match(offerText(p),/50\.00/); assert.equal(totals([p],p.purchased).pending,0);
 assert.match(offerText({...p,match:''}),/Confirm/);
 assert.doesNotMatch(offerText({...p,match:'different'}),/50/);
 assert.equal(select([p],'review','chip',p.purchased).length,1);
 assert.equal(restore(backup([p]))[0].review,p.review);
 assert.match(calendar([p]),/20261224/);
 assert.doesNotMatch(calendar([{...p,status:'waiting'}]),/20261224/);
 assert.throws(()=>validate({...p,review:'2026-12-19'}));
 assert.throws(()=>validate({...p,currentPrice:'3.142'}));
 for(const k of ['review','sku','currentPrice','match','channel'])delete p[k];
 assert.equal(restore(backup([p]))[0].currentPrice,'');
});

import {priceSample} from '../web/config.mjs';
import {compare,matchState,example,shift,offerFields,deadlines} from '../web/model.mjs';
const day='2026-12-22';
const mixer=example(day,[priceSample])[0];
test('the comparison checks the offer before showing any possible amount',()=>{
  const check=delta=>compare({...mixer,...delta},day);
  assert.equal(check({}).amount,5000);
  assert.equal(check({currentPrice:'229.98'}).amount,1);
  assert.equal(check({currentPrice:'0'}).amount,22999);
  assert.equal(check({currentPrice:'229.99'}).headline,'No price drop');
  for(const delta of [
    {currentPrice:'300'},{price:''},{currentPrice:''},{basis:''},{policyRead:''},{cutoff:shift(day,-1)},
    {seen:shift(day,-13)},{seen:shift(day,1)},{seen:''},{offerSku:'MIX-290b'},{offerSku:''},
    {offerChannel:'marketplace'},{channel:'other',offerChannel:'other'},{offerStore:'Outlet'},{store:''}
  ])assert.equal(check(delta).amount,null,JSON.stringify(delta));
  assert.equal(check({cutoff:day}).amount,5000);
  assert.equal(check({cutoff:'',review:shift(day,-1)}).amount,5000);
  assert.equal(matchState({...mixer,sku:''}).rows[1].state,'Missing');
  assert.equal(matchState({...mixer,sku:'mix-290b'}).rows[1].state,'Differs');
});
test('a saved offer never overrides mismatched fields or adds an unconfirmed refund',()=>{
  const withEvidence={...mixer,notes:'Personal notes',evidence:'Offer clipping',terms:'Contact in store'};
  assert.deepEqual(restore(backup([withEvidence]))[0],withEvidence);
  const item=validate({...withEvidence,offerStore:'New',match:'same'});
  assert.equal(item.match,'different');
  assert.doesNotMatch(offerText(item),/50\.00/);
  assert.equal(totals([item],day).pending,0);
  assert.deepEqual(deadlines(item).map(d=>d.key),['review','returns','warranty']);
  const events=calendar([item]);
  assert.doesNotMatch(events,/Offer clipping|Personal notes|New|MIX-290|Contact in store|229\.99/);
  assert.match(events,/Check price/);
  assert.doesNotMatch(events,/DTSTART;VALUE=DATE:20261228/);
  const old={...mixer};
  for(const k of Object.keys(offerFields))delete old[k];
  const loaded=restore(backup([old]))[0];
  assert.equal(loaded.sheet,'');
  assert.equal(loaded.review,mixer.review);
  assert.match(offerText(loaded),/50\.00/);
});
test('comparison dates, flags and user links are checked on restore',()=>{
  for(const bad of [{seen:'2026-02-30'},{cutoff:'2025-01-01'},{basis:'no'},{policyRead:1},
    {offerStore:'X\nBad'},{offerChannel:'constructor'},{url:'javascript:void(0)'},{terms:'X'.repeat(241)}])
    assert.throws(()=>restore(backup([{...mixer,...bad}])));
});
