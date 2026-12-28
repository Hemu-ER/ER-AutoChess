'use strict';
// Accelerated server-stage smoke: shortens timers only inside the test process.
// This does NOT establish real-time E2E, network resilience, or browser behavior.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'m1019-flow-'));
process.env.PORT='0';process.env.LIVE_DATA_DIR=temp;
const match=require('../js/server/server.cjs');
const bots=require('../js/server/match-bots.cjs');
const nap=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(){
 let client;
 try{
  for(let i=0;i<100&&!match.server.listening;i++)await nap(20);
  assert.ok(match.server.listening,'server listening');
  const base=`http://127.0.0.1:${match.server.address().port}`;
  const api=async(endpoint,body={},token='',session='')=>{
   const res=await fetch(base+'/api/'+endpoint,{method:'POST',headers:{'content-type':'application/json','x-live-token':token,'x-live-session':session},body:JSON.stringify(body)});
   return {ok:res.ok,status:res.status,data:await res.json()};
  };
  const account=await api('register',{username:'flow_test',password:'samplepassword',nickname:'흐름검증'});
  assert.equal(account.status,200);
  const created=await api('create',{maxPlayers:3},'',account.data.session);assert.equal(created.status,200);
  const token=created.data.token,room=match.rooms.get(created.data.room.roomId);
  const abort=new AbortController();client=abort;
  const response=await fetch(base+'/api/events?token='+token,{signal:abort.signal});assert.equal(response.status,200);
  assert.equal((await api('bot-add',{},token)).status,200);
  assert.equal((await api('bot-add',{},token)).status,200);
  assert.equal((await api('ready',{ready:true},token)).status,200);
  assert.equal((await api('start',{},token)).status,200);
  const human=[...room.players.values()].find(p=>!p.isBot),a=human.assets;
  a.owned=[{uid:21,characterId:'rio',star:1,location:'board',x:0,y:0,items:[]},{uid:22,characterId:'marcus',star:2,location:'board',x:2,y:1,items:[]},{uid:23,characterId:'aya',star:3,location:'board',x:0,y:2,items:[]},{uid:24,characterId:'leny',star:2,location:'bench',x:null,y:null,items:[]}];
  human.team=require('../js/server/match-economy.cjs').ownTeam(a);
  human.augments=['P24','P33'];a.augmentIds=human.augments;room.game.phase='prep';
  const set=(kind,value)=>api('purple-config',{kind,value},token);
  assert.equal((await set('chimeraId','22')).status,200);assert.equal(human.purpleChoice.chimeraId,'22');
  assert.equal((await set('synthesisId','23')).status,200);assert.equal(human.purpleChoice.synthesisId,'23');
  assert.equal((await set('chimeraId','24')).status,400);assert.equal((await set('synthesisId','999')).status,400);
  assert.equal((await api('economy',{cmd:'recall',uid:23},token)).status,200);assert.equal(human.purpleChoice.synthesisId,undefined);
  assert.equal((await set('chimeraId','')).status,200);assert.equal(human.purpleChoice.chimeraId,undefined);
  assert.equal((await set('synthesisId','21')).status,200);
  room.game.phase='combat';assert.equal((await set('synthesisId','22')).status,409);
  console.log('M11-21 API PASS: valid selection, bench / nonexistent rejection, recall clear, explicit clear, combat lock');
 }finally{client?.abort();await new Promise(resolve=>match.server.close(resolve));fs.rmSync(temp,{recursive:true,force:true});}
}
run().then(()=>process.exit(0)).catch(error=>{console.error(error);match.server.close();process.exit(1);});
