import test from 'node:test';
import assert from 'node:assert/strict';
import { ProductivityIntelligence } from '../src/productivity-intelligence.js';
const session=(date,duration=1800,subjectId='stats')=>({id:date+duration,subjectId,startedAt:date,duration});
test('ignores malformed and impossible focus records without inventing data',()=>{const r=ProductivityIntelligence.analyze([session('2026-11-01T10:00:00',120),{startedAt:'bad',duration:600},{startedAt:'2026-11-02T10:00:00',duration:-2},{startedAt:'2026-11-03T10:00:00',duration:90000}],{now:new Date(2026,10,19,12)});assert.equal(r.summary.sessionCount,1);assert.equal(r.dataQuality.ignoredRecords,3);});
test('aggregates exact daily, weekly and monthly seconds',()=>{const now=new Date(2026,10,19,12);const r=ProductivityIntelligence.analyze([session('2026-11-19T08:00:00',1200),session('2026-11-18T08:00:00',600)],{now});assert.equal(r.summary.allSeconds,1800);assert.equal(r.summary.weekSeconds,1800);assert.equal(r.summary.monthSeconds,1800);});
test('heatmap contains every calendar day and preserves zero-activity days',()=>{const r=ProductivityIntelligence.analyze([session('2026-01-01T08:00:00',60)],{now:new Date(2026,10,19)});assert.equal(r.heatmap.length,365);assert.equal(r.heatmap[0].seconds,60);assert.equal(r.heatmap[1].seconds,0);assert.equal(r.heatmap[1].missing,true);});
test('leap-year heatmap has 366 entries',()=>{const r=ProductivityIntelligence.analyze([],{now:new Date(2024,5,1)});assert.equal(r.heatmap.length,366);});
test('predictive values are estimates and remain finite for empty history',()=>{const r=ProductivityIntelligence.analyze([],{now:new Date(2026,10,19)});assert.equal(r.predictions.isEstimate,true);assert.equal(r.predictions.weeklySeconds,0);assert.equal(r.predictions.dailyTargetProbability,0);assert.ok(Number.isFinite(r.dna.stability));});
test('identifies weekday and hour from actual session timestamps',()=>{const r=ProductivityIntelligence.analyze([session('2026-11-19T09:00:00',3600),session('2026-11-12T09:30:00',1800)],{now:new Date(2026,10,19)});assert.equal(r.patterns.bestHour.hour,9);assert.equal(r.patterns.bestWeekday.day,4);});
test('session explorer filters by time, duration and subject',()=>{const list=[session('2026-11-19T09:00:00',3600,'stats'),session('2026-11-18T09:00:00',600,'math')];const out=ProductivityIntelligence.filterSessions(list,{query:'stats',minMinutes:30});assert.equal(out.length,1);assert.equal(out[0].subjectId,'stats');});

test('weekly forecast uses the current calendar week and comparable prior weekdays',()=>{
 const now=new Date(2026,10,19,12); // Thursday
 const records=[
  session('2026-11-13T09:00:00',7200), // Previous Friday: outside this calendar week
  session('2026-11-12T09:00:00',3600), // Previous Thursday, same weekday range
  session('2026-11-15T09:00:00',3600), // Previous Sunday
  session('2026-11-16T09:00:00',1800), // Current Monday
  session('2026-11-19T09:00:00',1800)  // Current Thursday
 ];
 const r=ProductivityIntelligence.analyze(records,{now});
 assert.equal(r.summary.weekSeconds,3600);
 assert.equal(r.summary.previous7Seconds,14400);
 assert.equal(r.summary.previousWeekToDateSeconds,3600);
 assert.equal(r.predictions.weeklySeconds,6300);
});
