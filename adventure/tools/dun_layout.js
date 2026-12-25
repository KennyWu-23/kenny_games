// 迷宮配置資料（在 play_t.html 裡跑，dun_docs.sh 用）：每座迷宮的房間、門、樓梯、升降台、登雲台、掉洞、入口、魔王、靈泉，印成 JSON
(()=>{const RW=20,RH=12,res=[];
for(const id of ['cellar','palace','lavacave','icepalace','tomb','sandcity','tower','bogcave','gearworks','cloudpalace']){
 const d=G.maps[id],b=d.base,C=b[0].length/RW,R=b.length/RH;
 const isRoom=(rx,ry)=>{if(rx<0||ry<0||rx>=C||ry>=R)return false;for(let y=2;y<=10;y++)for(let x=1;x<=18;x++)if(b[ry*RH+y][rx*RW+x]!=='w')return true;return false;};
 const rooms=[],links=[];
 for(let ry=0;ry<R;ry++)for(let rx=0;rx<C;rx++)if(isRoom(rx,ry)){rooms.push([rx,ry]);
  if(isRoom(rx+1,ry)){const c=b[ry*RH+6][rx*RW+19]+b[ry*RH+6][rx*RW+20]+b[ry*RH+7][rx*RW+19];if(c.replace(/w/g,'').length)links.push([rx,ry,'r',c]);}
  if(isRoom(rx,ry+1)){const c=b[ry*RH+11][rx*RW+9]+b[ry*RH+12][rx*RW+9]+b[ry*RH+13][rx*RW+9]+b[ry*RH+11][rx*RW+10];if(c.replace(/w/g,'').length)links.push([rx,ry,'d',c]);}}
 const rm=(x,y)=>[Math.floor(x/RW),Math.floor(y/RH)];
 const boss=d.ents.filter(e=>e.type==='boss'&&!e.guard).map(e=>rm(e.x,e.y));
 const guards=d.ents.filter(e=>e.guard).map(e=>rm(e.x,e.y));
 const marks=[];for(const e of d.ents){const [rx,ry]=rm(e.x,e.y);let k=null;if(e.type==='chest'){k={key:'key',bigkey:'bk',dmap:'map',compass:'cmp',peachbit:'peach'}[e.item]||(e.item&&e.item!=='money'&&!boss.some(b=>b[0]===rx&&b[1]===ry)?'tre':null);}else if(e.key)k='key';if(k)marks.push([rx,ry,k]);}
 const exits=d.exits.map(e=>rm(e.x,e.y));
 const spring=d.spring?[[d.spring[0],d.spring[1]]]:[];d.ents.filter(e=>e.type==='spring').forEach(e=>spring.push(rm(e.x,e.y)));
 const stairs=(d.stairs||[]).map(s=>[rm(s[0],s[1]),rm(s[2],s[3])]);
 const lifts=(d.lifts||[]).map(s=>[rm(s[0],s[1]),rm(s[2],s[3])]);
 const pads=d.ents.filter(e=>e.type==='cloudpad'&&e.warp).map(e=>[rm(e.x,e.y),rm(e.warp[0],e.warp[1])]);
 res.push({id,name:d.name,C,R,floors:d.floors||null,rooms,links,boss,guards,exits,marks,spring,stairs,lifts,pads,
  holes:Object.entries(d.drop||{}).map(([a,t])=>[a.split(',').map(Number),t.split(',').map(Number)]).concat((d.holes||[]).map(h=>[rm(h[0],h[1]),h[4].split(',').map(Number)]))});}
out("JSON"+JSON.stringify(res)+"END");})();
