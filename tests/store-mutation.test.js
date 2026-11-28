import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';

function withStorage(run){
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 const values=new Map();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:key=>values.has(key)?values.get(key):null,
  setItem:(key,value)=>values.set(key,String(value)),
  removeItem:key=>values.delete(key)
 }});
 try{return run()}finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else delete globalThis.localStorage;
 }
}

test('invalid plan patch does not partially change an existing plan',()=>{
 withStorage(()=>{
  const store=new Store();
  const subject=store.data.subjects[0];
  const plan=store.addPlan(1,subject.id,60);
  assert.throws(()=>store.updatePlan(plan.id,{weekday:4,minutes:0}),/5 to 1440/);
  assert.equal(store.data.plans[0].weekday,1);
  assert.equal(store.data.plans[0].minutes,60);
 });
});

test('invalid task patch does not partially change the task title',()=>{
 withStorage(()=>{
  const store=new Store();
  store.addTask('Original','medium');
  const task=store.data.tasks[0];
  assert.throws(()=>store.updateTask(task.id,{title:'Changed',priority:'urgent'}),/Invalid task priority/);
  assert.equal(task.title,'Original');
  assert.equal(task.priority,'medium');
 });
});

test('blank note title does not overwrite existing note content',()=>{
 withStorage(()=>{
  const store=new Store();
  store.addNote('Original title','Keep this body');
  const note=store.data.notes[0];
  assert.throws(()=>store.editNote(note.id,'   ','New body'),/Note title is required/);
  assert.equal(note.title,'Original title');
  assert.equal(note.body,'Keep this body');
 });
});
