// 產生 docs/game_guide.html 的「迷宮」一節：配置圖（SVG，從地圖資料畫）＋每座的入口、形狀、寶物、魔王、難度、招牌機關、流程。
// 用法：./dun_docs.sh（會先用 Chrome 讀地圖資料，再跑這支）。改了迷宮的流程或說明，就改下面的 INFO 再重跑。
// 注意：整節會重新產生，直接手改 game_guide.html 這一節的內容會被蓋掉。
const fs=require('fs'),path=require('path');const L=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const CW=58,CH=42,BW=50,BH=34;
const MK={tre:['寶','#ffd23a'],key:['鑰','#f0c860'],bk:['大','#ff9a50'],map:['圖','#8ee08a'],cmp:['盤','#7ad0f0'],peach:['桃','#ff9ac0']},MKO=['tre','bk','key','map','cmp','peach'];
const DC=c=>/N|Z/.test(c)?['#d8402e','魔王門']:/n/.test(c)?['#e8b830','小鑰匙門']:/v/.test(c)?['#a89a80','裂牆']:/z/.test(c)?['#b8743a','木柵']:/[qh]/.test(c)?['#b48ae0','清房柵門']:/!/.test(c)?['#8fa8a0','石閘門']:/m/.test(c)?['#5ad0f0','雷門']:/[?\/]/.test(c)?['#ff8a50','齒輪閘門']:/M/.test(c)?['#8a70b0','陰氣']:/A/.test(c)?['#d8b070','沙堆']:/r/.test(c)?['#5a9ae0','急流']:['#7a8ab0',''];
function svg(d){
  const W=d.C*CW+8,H=d.R*CH+8+(d.floors?10:0),oy=d.floors?12:4,ox=4;
  const cx=(rx)=>ox+rx*CW+CW/2,cy=(ry)=>oy+ry*CH+CH/2,o=[];
  const has=(a,rx,ry)=>a.some(p=>p[0]===rx&&p[1]===ry);
  o.push(`<svg viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto" xmlns="http://www.w3.org/2000/svg" font-family="Noto Sans TC,Microsoft JhengHei,sans-serif">`);
  if(d.floors)for(const f of d.floors){o.push(`<rect x="${ox+f.x*CW+1}" y="${oy+f.y*CH+1}" width="${f.w*CW-2}" height="${f.h*CH-2}" rx="6" fill="rgba(90,143,216,.08)" stroke="#5a8fd8" stroke-dasharray="3 3"/>`);}
  for(const [rx,ry,s,c] of d.links){const [col]=DC(c);
    if(s==='r')o.push(`<rect x="${ox+rx*CW+CW/2+BW/2-2}" y="${cy(ry)-3}" width="${CW-BW+4}" height="6" fill="${col}"/>`);
    else o.push(`<rect x="${cx(rx)-3}" y="${oy+ry*CH+CH/2+BH/2-2}" width="6" height="${CH-BH+4}" fill="${col}"/>`);}
  const line=(a,b,col,dash,arrow)=>{let [x1,y1,x2,y2]=[cx(a[0]),cy(a[1]),cx(b[0]),cy(b[1])];o.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.6" stroke-dasharray="${dash}"${arrow?' marker-end="url(#ar)"':''}/>`);};
  o.push(`<defs><marker id="ar" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L6,3L0,6z" fill="#ff8a7a"/></marker></defs>`);
  for(const [a,b] of d.stairs)line(a,b,'#c8e0ff','4 3');
  for(const [a,b] of d.lifts)line(a,b,'#5ad0f0','4 3');
  const pk=new Set();for(const [a,b] of d.pads){const k=[a,b].map(String).sort().join('|');if(pk.has(k))continue;pk.add(k);line(a,b,'#d8e4ff','2 3');}
  for(const [a,b] of d.holes)line(a,b,'#ff8a7a','1.5 2.5',true);
  for(const [rx,ry] of d.rooms){
    const boss=has(d.boss,rx,ry),gd=has(d.guards,rx,ry),ex=has(d.exits,rx,ry),sp=has(d.spring,rx,ry);
    o.push(`<rect x="${cx(rx)-BW/2}" y="${cy(ry)-BH/2}" width="${BW}" height="${BH}" rx="3" fill="${boss?'#4a2438':ex?'#2e4a6a':'#2a3552'}" stroke="${boss?'#ff8a7a':ex?'#a8c0f0':'#6a7aa8'}"/>`);
    const t=[boss&&['王','#ff8a7a'],gd&&['封','#e8a8ff'],ex&&['入','#ffffff'],sp&&['泉','#7ae0e8']].filter(Boolean);
    const mk=d.marks.filter(m=>m[0]===rx&&m[1]===ry).map(m=>m[2]).sort((p,q)=>MKO.indexOf(p)-MKO.indexOf(q)),ty=mk.length?cy(ry)-3:cy(ry)+4;
    t.forEach(([s,col],i)=>o.push(`<text x="${cx(rx)+(i-(t.length-1)/2)*13}" y="${ty}" font-size="11" text-anchor="middle" fill="${col}">${s}</text>`));
    mk.forEach((k,i)=>o.push(`<text x="${cx(rx)+(i-(mk.length-1)/2)*10}" y="${cy(ry)+(t.length?12:4)}" font-size="9" text-anchor="middle" fill="${MK[k][1]}">${MK[k][0]}</text>`));
  }
  if(d.floors)for(const f of d.floors){const t=f.tag==='上'||f.tag==='下'?f.name:f.tag;o.push(`<rect x="${ox+f.x*CW+2}" y="${oy+f.y*CH-9}" width="${t.length*(t.length>3?9:7)+6}" height="11" rx="3" fill="#1a1630" stroke="#5a8fd8" stroke-width=".6"/>`);o.push(`<text x="${ox+f.x*CW+5}" y="${oy+f.y*CH}" font-size="9" fill="#9ac0f0">${t}</text>`);}
  o.push('</svg>');return o.join('');
}
const INFO={
cellar:{n:1,reg:'迷霧竹林',ent:'迷霧竹林的草叢底下',shape:'3×3 的蛇形，一路往地底鑽；入口在左上，魔王在最深的右下角',tre:'霹靂彈',boss:'青竹妖',tier:'教學段（小妖怪碰到扣半顆心）',
 mech:'竹根叢把每間房間隔成彎路；竹筍割得掉，過 9 秒（或離開房間再回來）又長回來；裂牆炸開變成回頭的捷徑，地窖從一條路變成一張網',
 flow:['入口 → 竹筍迴廊（地圖藏在竹筍堆裡）→ 遊魂房（小鑰匙①）','石墩踩板房：石墩沿著竹根中間的路推上紅踩板，再踩綠踩板，往西的石閘門打開','開鎖門進寶物房拿霹靂彈，炸開寶物房西邊的裂牆才走得下去','弓手房（小鑰匙②、羅盤）→ 大鑰匙房 → 靈泉前廳 → 青竹妖'],
 also:'另外三道裂牆（入口↓弓手房、竹筍迴廊↓寶物房、寶物房↓靈泉前廳）炸開都是捷徑。'},
palace:{n:2,ent:'赤沙河的河心小島：踩著淺灘急流過去，用霹靂彈炸開擋住石階的裂石',shape:'一圈環形水道，中間是魔王的水池；水一直順時針流',tre:'水龍珠',boss:'鯰魚大王',tier:'教學段（小妖怪碰到扣半顆心）',
 mech:'水流會把人往下游推，太急的段落逆著走不過去（單行道）；「水車」被水彈打中就倒轉，整圈水流跟著反過來',
 flow:['入口正對著魔王大門，但大門鎖著','西南急流房：逆流走到上游的罐子拿小鑰匙①','河童房：地圖在中間水路的石台上（北邊門口的急流把人沖上去、回不來）','水閘房打開關，大鑰匙房的水位降下去，露出石台和大鑰匙','寶物房清房拿水龍珠','水車房：往南的大瀑布逆著沖上來，用水彈打對岸的水車讓整圈水流倒轉','螃蟹房清房拿小鑰匙②、羅盤（這裡也有水車，打一下轉回來，不會卡死）','開往西的鎖門回到入口 → 鯰魚大王']},
lavacave:{n:3,ent:'赤焰谷北邊，一圈大石頭圍著的石階',shape:'火山的剖面：最底下一排 4 間是山腳，往上 3 間、2 間，最頂端的火山口是魔王房',tre:'火葫蘆',boss:'火鴉王',tier:'扣一顆心',
 mech:'「熔岩潮」焦黑的石地每隔幾秒發紅冒泡、熔岩一波波漫上來又退下去；水龍珠的水彈打進熔岩，前面一片凝成石頭（10 秒後熔回去）',
 flow:['山腳入口 → 熔岩潮走廊 → 火蝠房清房（小鑰匙①）','開鎖門進寶物房拿火葫蘆','燒掉東邊的木柵進岩洞：藍罐裡有小鑰匙②、羅盤（裂牆接回火蝠房）','回入口燒掉北邊的木柵 → 燭台房點亮四座燭台（上面兩座被熔岩圍著，要遠遠射火球）打開石門 → 大鑰匙房','寶物房往北開鎖門 → 火口前（靈泉、最快的熔岩潮）→ 火鴉王'],
 also:'東邊的熔岩池用水龍珠冷卻熔岩，踩著過去拿小島上的地圖。'},
icepalace:{n:4,ent:'寒霜嶺北邊的山崖底下',shape:'雪花形：中央圓廳往西、北、東伸出三條冰臂，每條盡頭一座冰晶；魔王在圓廳正下方的地下一層',tre:'寒冰珠',boss:'霜狼',tier:'扣一顆心',
 mech:'「鏡冰」一踩上去就順著方向一直滑，撞到東西才停，石墩推上去也一路滑；冰晶用武器打亮；三座冰晶都亮，圓廳的冰封才裂開露出冰階',
 flow:['入口北邊的鏡冰滑道：看準石柱滑到出口，右上角小台子上有小鑰匙①','西臂：雪人房清房開柵門，冰晶①被冰塊包住，用火葫蘆融掉再打亮（旁邊有地圖）','北臂：開鎖門進寶物房拿寒冰珠；第二間鏡冰滑道要把石墩推到對的位置當煞車，才滑得到冰晶②','東臂：用寒冰珠把水池凍出一條路（小鑰匙②、羅盤），開鎖門後門口往回沖的急流也凍住，清房拿大鑰匙、打亮冰晶③','圓廳的冰階打開，用大鑰匙開門下去打霜狼']},
tomb:{n:5,ent:'荒墳坡北邊，點亮燭台才打得開',shape:'上下兩層：上層「墓道」有點暗，下層「墓室」一片漆黑',tre:'長明燈',boss:'殭屍將軍',tier:'扣一顆心',
 mech:'上層地上塌陷的洞，踩進去掉到下層（不扣血；同一間的不同洞掉到不同房間）；推得動的石棺；拿到長明燈之前只看得到身邊一小圈',
 flow:['入口 → 棺材房：推開石棺，底下壓著小鑰匙①','開鎖門進陪葬坑，跳進大洞到下層的落坑房','寶物房清房拿長明燈，西邊的柵門跟著打開 → 骸骨房（石階回上層入口）','黑暗迷宮（小鑰匙②、羅盤）→ 被陰氣封住的墓室，用長明燈驅散，清房拿大鑰匙','上層的壁畫房用照妖鏡照開假牆拿地圖，往東開鎖門到墓室大廳（靈泉；兩個洞各掉到黑暗迷宮和殭屍陷阱房）','用大鑰匙開墓門、點亮兩旁的燭台移開石板 → 殭屍將軍']},
sandcity:{n:6,ent:'蜃氣沙漠西北邊的大流沙漩渦，被吞下去就掉進來（西城門的石階回沙漠）',shape:'被沙埋了一半的古城：一條東西大街貫穿全城，兩旁是民宅、神廟、風車塔、地下水道、市集、王宮前院',tre:'芭蕉扇',boss:'沙蠍女王',tier:'扣一顆心，妖怪多一點血、出招比較快',
 mech:'沙暴一陣一陣地吹，躲在斷柱的背風處趁風停往前跑；「大風車」被芭蕉扇搧中就倒著轉，整座城的風向切換（風口停、沙暴轉向）；地下水道一片漆黑',
 flow:['西城門 → 民宅：推開堵住小房間的石墩，罐子裡有小鑰匙①','大街一（沙暴）→ 噴泉廣場：綠洲是海市蜃樓、底下是流沙；照妖鏡照開井口的假石頭，下去是地下水道，小島上有地圖','廣場往北開鎖門進神廟，清房拿芭蕉扇','大街三整條陷成流沙，沙蟲鑽來鑽去 → 大街四：吹開沙堆進風車塔，搧大風車讓東邊風口的狂風停下來','市集：兩座石墩繞過流沙推上紅踩板，出現小鑰匙②（羅盤在東南角）','開鎖門進王宮前院清房拿大鑰匙 → 大街盡頭的王宮，沙蠍女王']},
tower:{n:7,ent:'鳴雷山北邊，兩根雷樁充飽電才打得開',shape:'五層高塔，每層只有兩三間；樓梯一層在西、一層在東',tre:'雷令旗',boss:'雷鼓獸',tier:'扣一顆心，妖怪多一點血、出招比較快',
 mech:'「升降台」被雷打中就兩頭一起充電，之後 1F 和 4F 站上去就互通；塌樓板掉下去回下一層；5F 塔頂的強風一陣一陣地吹',
 flow:['1F 塔門 → 守衛房清房（小鑰匙①）','2F 雷樁房：窗外的雷劈到雷樁上，三根都充電開雷門（一根被石墩堵在隔間裡）→ 樓梯間（地圖）→ 塌樓板房（掉下去回 1F；清房後露出樓梯）','3F 雷鳥房 → 開鎖門進寶物房清房拿雷令旗 → 大窗台：飛雲履跳過塌出來的溝（小鑰匙②、羅盤）','4F：插雷令旗充三根雷樁開雷門 → 大鑰匙房；往南開鎖門替升降台充電（回程捷徑）','5F 塔頂前廳：躲在柱子後面趁風停往前走 → 雷鼓獸']},
bogcave:{n:8,ent:'幽影沼澤東北邊，洞口前圍著一圈毒沼',shape:'一棵倒過來的樹根：入口在最上面，往下分成東、西兩條支流，魔王在正中間的「毒心」',tre:'淨瓶',boss:'蟾蜍王',tier:'扣一顆心，妖怪多一點血、出招比較快',
 mech:'三口「毒泉」，淨瓶淨化一口，整座洞的毒水溝就退一截；「巨大毒菇」用火葫蘆燒掉；寒冰珠只凍得住毒泉③那間的毒水溝',
 flow:['分岔口（靈泉）→ 東支流：先經過毒泉①（還沒有淨瓶）→ 水蛭池清房（小鑰匙①）','開鎖門進寶物房清房拿淨瓶（往南去蛙巢的柵門打開）','回頭淨化毒泉①，西支流露出來 → 淨化毒泉② → 火葫蘆燒掉巨大毒菇 → 毒菇林（地圖）','西支流下段：四池毒沼淨化乾淨出小鑰匙②（羅盤在毒瘴後面）→ 開鎖門到西支流底清房拿大鑰匙','毒泉③在一大片毒水溝中間，淨瓶射不到，用寒冰珠凍出冰路走過去淨化','毒心大門前的毒水退掉 → 蟾蜍王']},
gearworks:{n:9,ent:'千機城西北邊，兩個開關都打開才進得去',shape:'兩個咬在一起的齒輪環：左環、右環各 8 間，中間一排兩環共用，魔王在最上面',tre:'乾坤圈',boss:'木甲將軍',tier:'扣一顆半心，妖怪多一點血、出招更快',
 mech:'中樞的兩根大搖桿：打一下那一環轉一格，齒輪閘門換一邊開、輸送帶全部倒過來（左環紅、右環藍）；逆向輸送帶用風火輪衝上去；乾坤圈卡住刀輪閘、隔著機關坑打開關',
 flow:['入口 → 輸送帶房 → 弩手房清房（小鑰匙①）','中樞轉右軸 → 滾輪房 → 開鎖門進寶物房清房拿乾坤圈','逆向輸送帶：踩風火輪逆著衝上去（小鑰匙②）→ 開關房：乾坤圈隔著機關坑打開關（羅盤）','回中樞轉左軸 → 刀輪閘迴廊：乾坤圈卡住三排刀輪 → 滾輪房（地圖）→ 開鎖門到木人房','頂層樓梯口清房（開回中樞的柵門）→ 右軸轉回來 → 傀儡房清房拿大鑰匙 → 木甲將軍']},
cloudpalace:{n:10,ent:'雲海天路北邊的宮殿，兩座天燈都點亮才打得開',shape:'漂在雲海上的一群島：中央天宮 6 間，四個角各一座 3 間的外島',tre:'沒有（用前面拿到的全部道具）',boss:'幻天魔君（最終魔王）',tier:'扣一顆半心，妖怪多一點血、出招更快',
 mech:'「登雲台」站上去駕筋斗雲飛到外島；四道封印由之前魔王的幻影守著（代替大鑰匙）；天梯的妖兵一波一波衝下來',
 flow:['南天門 → 西廂、東廂各有兩座登雲台，四座外島的順序自己選','西北島「冰火台」：火葫蘆融冰塊、寒冰珠凍天河、水龍珠或風火輪過熔岩 → 熔岩潮房小鑰匙 → 火鴉王的幻影','東北島「雷雲台」：插雷令旗充兩根雷樁（一根在熔岩溝對面，風火輪衝過去）→ 塌雲道的浮雲上拿小鑰匙 → 雷鼓獸的幻影','西南島「幻影迴廊」（一片漆黑）：長明燈驅散陰氣、照妖鏡照開假牆 → 黑暗迷宮小鑰匙 → 殭屍將軍的幻影','東南島「機關台」：芭蕉扇吹開沙堆、輸送帶上用乾坤圈卡住刀輪閘 → 毒雲房避毒珠過毒水溝、淨瓶化毒瘴拿小鑰匙 → 木甲將軍的幻影','四道封印都破了，天宮大殿北邊的石閘門打開 → 天梯三波妖兵（打完拿 100 兩）→ 幻天魔君'],
 also:'東南島毒雲房西邊的兩池毒沼淨化乾淨，出一片蟠桃碎片。'}};
const REG={cellar:'迷霧竹林',palace:'赤沙河',lavacave:'赤焰谷',icepalace:'寒霜嶺',tomb:'荒墳坡',sandcity:'蜃氣沙漠',tower:'鳴雷山',bogcave:'幽影沼澤',gearworks:'千機城',cloudpalace:'雲海天路'};
const leg=[['#7a8ab0','一般通道'],['#e8b830','小鑰匙門'],['#d8402e','魔王門'],['#a89a80','裂牆（霹靂彈）'],['#b8743a','木柵（火葫蘆）'],['#b48ae0','清房柵門'],['#8fa8a0','石閘門'],['#5ad0f0','雷門'],['#ff8a50','齒輪閘門'],['#5a9ae0','急流']];
let h=[];
h.push(`  <section id="dungeons"><h2>迷宮<small>十座迷宮，每座一種整體形狀和招牌機關（2026-12-25 重新規劃後的版本）</small></h2>`);
h.push(`    <p class="legend">配置圖：方格是房間（入＝入口、王＝魔王房、泉＝靈泉、封＝封印守衛；下面一排小字是房裡拿得到的東西：`+MKO.map(k=>`<b style="color:${MK[k][1]};font-weight:normal">${MK[k][0]}</b>＝${{tre:'寶物',key:'小鑰匙',bk:'大鑰匙',map:'地圖',cmp:'羅盤',peach:'蟠桃碎片'}[k]}`).join('、')+`），房間之間的色塊是門：`+leg.map(([c,t])=>`<span class="sw" style="background:${c}"></span>${t}`).join('　')+`；虛線是樓梯、升降台或登雲台的航線，紅色點線箭頭是掉洞（掉到哪一間）。</p>`);
h.push(`    <div class="grid wide">`);
for(const d of L){const I=INFO[d.id];
 h.push(`    <article class="card dun" id="d-${d.id}">`);
 h.push(`      <h3><span class="no">第 ${I.n} 座</span>${d.name}<code>${d.id}</code></h3>`);
 h.push(`      <div class="dmap">${svg(d)}</div>`);
 h.push(`      <dl><dt>入口</dt><dd><span class="tag">${REG[d.id]}</span>${I.ent}</dd><dt>形狀</dt><dd>${I.shape}（${d.rooms.length} 間${d.floors?'、'+d.floors.length+' 層':''}）</dd><dt>寶物</dt><dd>${I.tre}</dd><dt>魔王</dt><dd>${I.boss}</dd><dt>難度</dt><dd>${I.tier}</dd><dt>招牌機關</dt><dd>${I.mech}</dd></dl>`);
 h.push(`      <p><b>流程：</b></p><ol>`+I.flow.map(s=>`<li>${s}</li>`).join('')+`</ol>`+(I.also?`<p class="also">${I.also}</p>`:''));
 h.push(`    </article>`);}
h.push(`    </div>`);h.push(`  </section>`);
const f=path.join(__dirname,'..','..','docs','game_guide.html');let doc=fs.readFileSync(f,'utf8');const NL=doc.includes('\r\n')?'\r\n':'\n';
const a=doc.indexOf('  <section id="dungeons">'),b=doc.indexOf('  <section id="bosses">');
if(a<0||b<0||b<a){console.log('game_guide.html 裡找不到「迷宮」或「魔王」那一節');process.exit(1);}
doc=doc.slice(0,a)+h.join('\n').replace(/\r?\n/g,NL)+NL+doc.slice(b);fs.writeFileSync(f,doc);console.log('已更新 docs/game_guide.html 的迷宮一節（'+L.length+' 座）');
