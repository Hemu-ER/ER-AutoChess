(function(root){'use strict';
const valid=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<3&&y>=0&&y<3;
const ownX=(team,x)=>team==='A'?x:5-x;
const enemyZone=(owner,row,u)=>Number.isInteger(row)&&u.team!==owner&&u.y===row&& (owner==='A'?u.x>=3&&u.x<=5:u.x>=0&&u.x<=2);
function sniperPool(random=Math.random,previous=[]){
 const candidates=[0,1].flatMap(x=>[0,1,2].map(y=>({x,y})))
   .filter(cell=>!previous.some(old=>cell.x===old.x&&cell.y===old.y));
 return Array.from({length:2},()=>candidates.splice(Math.floor(random()*candidates.length),1)[0]);
}
function sniperPoints(pool,count,team){return (Array.isArray(pool)?pool:[]).filter(p=>valid(p.x,p.y)&&p.x<2).slice(0,Math.min(2,count)).map(p=>({x:ownX(team,p.x),y:p.y}));}
const api={valid,ownX,enemyZone,sniperPool,sniperPoints};if(typeof module==='object'&&module.exports)module.exports=api;else root.LIVEBoardEffects=api;
})(globalThis);
