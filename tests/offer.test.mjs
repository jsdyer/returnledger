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
