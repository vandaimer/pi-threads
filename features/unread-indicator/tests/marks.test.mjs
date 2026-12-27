import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readMarks} from '../marks.ts';

const row={conversation:'17',last:12,answeredAt:100};
test('marks survive reloads, respect newer marks and only advance on matching answers',t=>{
  const key='["person","session"]',id='pithreads.core.read:'+key+':17';
  const data=new Map([[id,'11']]);
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage});
  let changes=0;
  const store=readMarks(key,()=>changes++);
  assert.ok(store.poll([row]));
  assert.equal(store.poll([row]),false);
  const view=store.snapshot();
  view.shown({...row,answeredAt:0},0);
  view.shown(row,99);
  assert.equal(changes,0);
  view.shown(row,100);
  view.mark(row);
  assert.equal(changes,1);
  assert.equal(data.get(id),'12');
  assert.ok(view.unread(row));
  const reload=readMarks(key,()=>{});
  reload.poll([row]);
  assert.equal(reload.snapshot().unread(row),false);
  assert.ok(reload.snapshot().unread({...row,last:13}));
  data.set(id,'15');
  reload.snapshot().mark({...row,last:13});
  assert.equal(data.get(id),'15');
  assert.equal(reload.snapshot().unread({...row,last:15}),false);
  data.set(id,'16');
  assert.ok(reload.poll([row]));
  assert.equal(reload.snapshot().unread({...row,last:16}),false);
});

test('blocked storage keeps marks in the session cache',t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('blocked')}});
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage});
  const store=readMarks('blocked',()=>{});
  store.snapshot().mark(row);
  store.poll([row]);
  assert.equal(store.snapshot().unread(row),false);
});
