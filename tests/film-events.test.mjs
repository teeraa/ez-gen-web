import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
import vm from 'node:vm';
const source=ts.transpileModule(fs.readFileSync('src/lib/film-events.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
function setup(){
 const timers=[],streams=[],calls=[];
 const context={exports:{},encodeURIComponent,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout:id=>{if(id)timers[id-1].fn=()=>{}}};
 vm.runInNewContext(source,context);
 const open=url=>{const on={};const s={url,readyState:1,closed:false,addEventListener:(t,f)=>{on[t]=f},close(){s.closed=true},fire:t=>on[t]?.()};streams.push(s);return s};
 const stop=context.exports.watchFilmEpisode('a/b',{open,onLive:v=>calls.push(`live:${v}`),onChange:()=>calls.push('change')});
 return{timers,streams,calls,stop,watch:context.exports.watchFilmEpisode};
}
test('is live only once events are delivered and reports changes',()=>{
 const {streams,calls}=setup();
 assert.equal(streams[0].url,'/api/proxy/film/episodes/a%2Fb/events');
 streams[0].fire('open');assert.deepEqual(calls,[]);
 streams[0].fire('ready');streams[0].fire('change');assert.deepEqual(calls,['live:true','change']);
});
test('a dropped stream is left to the browser; a refused one is opened again later',()=>{
 const {streams,calls,timers}=setup();
 streams[0].fire('ready');streams[0].readyState=0;streams[0].fire('error');
 assert.deepEqual(calls,['live:true','live:false']);assert.equal(timers.length,0);
 streams[0].readyState=2;streams[0].fire('error');
 assert.equal(timers.length,1);assert.equal(timers[0].ms,30000);timers[0].fn();assert.equal(streams.length,2);
});
test('stopping closes the stream, goes back to polling and ignores late events',()=>{
 const {streams,calls,timers,stop}=setup();
 streams[0].readyState=2;streams[0].fire('error');stop();timers[0].fn();
 assert.equal(streams.length,1);assert(streams[0].closed);
 const before=calls.length;streams[0].fire('change');streams[0].fire('ready');assert.equal(calls.length,before);assert.equal(calls.at(-1),'live:false');
});
test('without EventSource it does nothing',()=>{
 const {watch}=setup();const calls=[];watch('x',{onLive:v=>calls.push(v),onChange:()=>calls.push('change')})();assert.deepEqual(calls,[]);
});
