import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
import vm from 'node:vm';
const source=ts.transpileModule(fs.readFileSync('src/lib/live.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const settle=async()=>{for(let i=0;i<6;i++)await Promise.resolve()};
function setup(){
 const timers=new Map(),streams=[];let id=0,shown=true,onShow=()=>{};
 const context={exports:{},AbortController,Promise,JSON,setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:i=>timers.delete(i)};
 vm.runInNewContext(source,context);
 const open=()=>{const on={};const s={readyState:1,closed:false,addEventListener:(t,f)=>{on[t]=f},close(){s.closed=true},fire:(t,data)=>on[t]?.({data})};streams.push(s);return s};
 const live=context.exports.createLive({open,visible:{now:()=>shown,watch:f=>{onShow=f}}});
 const fire=()=>{const [k,t]=[...timers].at(-1);timers.delete(k);t.fn();return t.ms};
 return{live,streams,timers,fire,show:v=>{shown=v;onShow()},poll:o=>context.exports.startLivePoll({live,visible:()=>shown,...o})};
}
test('one stream for every listener, opened with the first and closed with the last',()=>{
 const {live,streams}=setup();const a=live.listen(['film'],()=>{}),b=live.listen(null,()=>{});
 assert.equal(streams.length,1);a();assert(!streams[0].closed);b();assert(streams[0].closed);
});
test('listeners hear their own topics; a new stream or a change without topics reaches all',()=>{
 const {live,streams}=setup();const got=[];live.listen(['film'],()=>got.push('film'));live.listen(['points'],()=>got.push('points'));live.listen(null,()=>got.push('any'));
 const s=streams[0];assert(!live.isLive());s.fire('ready');assert(live.isLive());assert.deepEqual(got.splice(0),['film','points','any']);
 s.fire('change','{"topics":["points"]}');assert.deepEqual(got.splice(0),['points','any']);
 s.fire('ready');assert.deepEqual(got,[],'the browser reconnected: the server reports what was missed');
 s.fire('change','{"topics":[]}');assert.equal(got.splice(0).length,3);s.fire('change','broken');assert.equal(got.length,3);
});
test('a dropped stream is left to the browser, a refused one is opened again later',()=>{
 const {live,streams,fire}=setup();live.listen(null,()=>{});streams[0].fire('ready');streams[0].readyState=0;streams[0].fire('error');
 assert(!live.isLive());assert.equal(streams.length,1);streams[0].readyState=2;streams[0].fire('error');assert.equal(fire(),30000);assert.equal(streams.length,2);
});
test('a hidden tab holds no stream',()=>{
 const {live,streams,show}=setup();live.listen(null,()=>{});streams[0].fire('ready');show(false);assert(streams[0].closed);assert(!live.isLive());
 streams[0].fire('change','{"topics":[]}');show(true);assert.equal(streams.length,2);
});
test('polls fast without events and slowly with them, and loads on an event',async()=>{
 const {streams,timers,fire,poll}=setup();let calls=0;const stop=poll({topics:['video'],everyMs:3000,load:async()=>{calls++}});
 assert.equal(fire(),3000);await settle();assert.equal(calls,1);
 streams[0].fire('ready');await settle();assert.equal(calls,2);assert.deepEqual([...timers.values()].map(t=>t.ms),[15000]);
 streams[0].fire('change','{"topics":["film"]}');await settle();assert.equal(calls,2);
 streams[0].fire('change','{"topics":["video"]}');await settle();assert.equal(calls,3);
 streams[0].readyState=0;streams[0].fire('error');assert.deepEqual([...timers.values()].map(t=>t.ms),[3000]);
 stop();assert.equal(timers.size,0);assert(streams[0].closed);
});
test('a change during a load is followed by one more load, never two at once',async()=>{
 const {streams,poll}=setup();const waiting=[];poll({topics:null,everyMs:3000,load:()=>new Promise(r=>waiting.push(r))});
 streams[0].fire('ready');streams[0].fire('change','{"topics":["film"]}');streams[0].fire('change','{"topics":["film"]}');assert.equal(waiting.length,1);
 waiting[0]();await settle();assert.equal(waiting.length,2);waiting[1]();await settle();assert.equal(waiting.length,2);
});
