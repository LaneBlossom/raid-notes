// Raid Notes BiS calculation core (shared by bis-check.html and the v2 compare page).
// Pure calculations only: no DOM, no storage, no page globals. Everything a page used to read from its own
// state (duty, job, my gear, the reference set, food, target GCD) is passed in through BisCore.create(data).context(...).
// The functions below were ported verbatim from bis-check.html; "v1 :123" is the line they came from in bis-check.html
// before it started loading this file (commit 76c4935). bis-check.html now calls these instead of its own copies.
// api/tests/bis-core-parity.test.mjs checks the results against frozen answers (api/tests/fixtures/bis-v1-golden.json);
// a deliberate change of results means refreezing them. When this file changes, bump VERSION and the ?v= with which
// bis-check.html loads it (tools/check.py fails while they differ), so no browser keeps a stale copy.
(function(root){
'use strict';
const VERSION='8';

function create(data){
 if(!data||!Array.isArray(data.catalog)||!data.dutyConfig||!data.meldData||!data.stones)throw new Error('BisCore.create: catalog, dutyConfig, meldData and stones are required');
 const allGear=data.catalog,dutyConfig=data.dutyConfig,DUTIES=dutyConfig.duties,meldData=data.meldData,stones=data.stones;
 // Raid tier names (M5S–M8S is 'cruiser') come from the site name table: names.json → rn-names.js, RNNames.tier().
 // The page puts rn-names.js in <head>; without it (tests) the label written here is used. Item names stay as the game has them.
 const cruiserTier=()=>root.RNNames?.tier?.('cruiser')||'中重量級';
 if(DUTIES.cruiser)DUTIES.cruiser=[cruiserTier()+'零式',...DUTIES.cruiser.slice(1)];
 const supportedDuty=d=>Object.hasOwn(DUTIES,d);
 const teaPresets=data.teaPresets||{},extraDutyPresets=data.extraDutyPresets||{},marketAlternatives=data.marketAlternatives||{};
 const rnFoodData=data.foods||{foods:{},later:{},presets:{}};
 // Caches shared by every context made from this data (keys always include duty and/or job).
 const gearByJob=new Map(),expandedPresets=new Map(),foodCache=new Map(),cruiserMealCodes=new Map(),topMealCache=new Map(),dutyDefaultMeals=new Map(),meldCandidateCache=new Map();
 // routeMeldStates results per gear object, then job and current materia (the answer depends on nothing else).
 const meldStateCache=new WeakMap();
 // v1 :1048
 const levelData={70:{main:292,sub:364,div:900,tank:105,other:125},80:{main:340,sub:380,div:1300,tank:115,other:165},90:{main:390,sub:400,div:1900,tank:156,other:195},100:{main:440,sub:420,div:2780,tank:190,other:237}};
 // v1 :1096
 const profiles={PLD:{name:'騎士',main:1,mod:100,tank:true},DNC:{name:'舞者',main:2,mod:115},WAR:{name:'戰士',main:1,mod:105,tank:true,hit:'guaranteed'},...{"WHM":{"name":"白魔法師","main":5,"mod":115,"haste":0,"magic":true,"healer":true},"SCH":{"name":"學者","main":5,"mod":115,"haste":0,"magic":true,"healer":true},"AST":{"name":"占星術師","main":5,"mod":115,"haste":0,"magic":true,"healer":true},"SGE":{"name":"賢者","main":5,"mod":115,"haste":0,"magic":true,"healer":true},"MNK":{"name":"武僧","main":1,"mod":110,"haste":20},"DRG":{"name":"龍騎士","main":1,"mod":115,"haste":0},"RPR":{"name":"奪魂者","main":1,"mod":115,"haste":0},"BRD":{"name":"吟遊詩人","main":2,"mod":115,"haste":0},"MCH":{"name":"機工士","main":2,"mod":115,"haste":0},"BLM":{"name":"黑魔道士","main":4,"mod":115,"haste":0,"magic":true},"SMN":{"name":"召喚士","main":4,"mod":115,"haste":0,"magic":true},"RDM":{"name":"赤魔道士","main":4,"mod":115,"haste":0,"magic":true},"PCT":{"name":"繪靈法師","main":4,"mod":115,"haste":0,"magic":true}},...{"DRK":{"name":"暗黑騎士","main":1,"mod":105,"haste":0,"tank":true},"GNB":{"name":"絕槍戰士","main":1,"mod":100,"haste":0,"tank":true},"NIN":{"name":"忍者","main":2,"mod":110,"haste":15,"tank":false},"SAM":{"name":"武士","main":1,"mod":112,"haste":13,"tank":false},"VPR":{"name":"毒蛇劍士","main":2,"mod":110,"haste":15,"tank":false}}};
 // v1 :1097
 const supportedJob=j=>Object.hasOwn(profiles,j);
 // v1 :1098
 const tankJob=j=>!!profiles[j]?.tank;
 // v1 :1099
 const splitWeapon=j=>j==='PLD';
 // v1 :1100
 const mainLabel=j=>({1:'力量',2:'敏捷',4:'智力',5:'精神'})[profiles[j]?.main]||'力量';
 // v1 :1101
 const magicJob=j=>!!profiles[j]?.magic;
 // v1 :1102
 const healerJob=j=>!!profiles[j]?.healer;
 // v1 :1117
 const isOccultCrescentArmor=g=>g?.il===745&&/^Arcanaut's /.test(g.en||'');
 // v1 :1120
 // The catalog mixes the conditional number into v.d for some roles and into
 // mainVariants for others. The island armor's unbuffed i745 stats are uniform by slot.
 const occultBaseMain={頭:403,身體:639,手:403,腿:639,腳:403};
 // v1 :1121
 const occultRaidBase=new Map(allGear.filter(isOccultCrescentArmor).map(g=>[g.id,{...g,v:{...g.v,d:occultBaseMain[g.slot]??g.v.d}}]));
 // v1 :1094
 // TC (繁中服) patch the data is pinned to: dutyConfig.tc (patch, maxItemLevel, allowIds, denyIds, sources).
 // An item counts as obtainable on the TC server only if its item level is within the patch's cap or it is listed in
 // allowIds; denyIds always wins. Without dutyConfig.tc the cap is i765, the 7.3 cap the site was built with.
 const TC=Object.assign({patch:'7.3',maxItemLevel:765,allowIds:[],denyIds:[]},dutyConfig.tc||{});
 const tcAllowIds=new Set(TC.allowIds),tcDenyIds=new Set(TC.denyIds);
 const tcAllowed=g=>!!g&&!tcDenyIds.has(g.id)&&(g.il<=TC.maxItemLevel||tcAllowIds.has(g.id));
 const actualPieceFilter=tcAllowed;
 // v1 :1550
 // Keep the source indices stable for saved builds. An Eden clear reward is a distinct route, not a GCD duplicate.
 const isFruReward=g=>g?.id>=44721&&g.id<=44742;
 // v1 :3380-3387
 const teaGoals={
  sync:{name:'通用同步範例（非 BiS）',values:{d:1317,w:100,c:1314,t:1314,h:0,s:0,n:0},
    note:'主屬性與兩條副屬性壓滿的對照例；信念也可依配裝替換為直擊。'},
  pldTrue:{name:'騎士 2.50｜作者 BiS',values:{d:1309,w:100,c:1306,t:1181,h:168,s:0,n:163},
    note:'XivGear／The Balance 的國際服 7.4 方案。只列該套裝備與鑲嵌加成，含義武與部分舊裝；不等於進本門檻。'},
  dncRelic:{name:'舞者｜作者 BiS（義武）',values:{d:1310,w:100,c:1099,t:1177,h:592,s:0,n:0},
    note:'XivGear 舞者的絕亞義武方案。'}
 };
 // v1 :1166
 const stoneStats=['n','h','c','t','s','p'],roman=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
 // v1 :2047
 const verifiedDungeonGear=[["Shadowless ",475,30617,"漆黑決戰諾弗蘭特"],["Heirloom ",485,32579,"魔術工坊瑪托雅工作室"],["YoRHa Type-53 ",490,30680,"人偶軍事基地"],["YoRHa Type-55 ",520,33563,"希望之砲臺：塔"],["Ktiseos ",542,34626,"創造環境極北造物院"],["The Last ",560,34830,"末世終跡等 Lv.90 初期副本"],["Troian ",595,38157,"異界孤城特羅亞宮廷"],["Manalis ",605,38958,"雪山奧窟冥魂石洞"],["Distance ",625,40241,"間歇靈泉哈姆島"],["Voidmoon ",635,40766,"異界深淵月面地下溪谷"],["Riversbreath ",650,41936,"叢林激流生息河岸"],["Skydeep ",666,42244,"神聖禁地深空天坑"],["Vanguard ",672,42398,"前哨基地先鋒營"],["Origenics ",678,42529,"魂魄工廠創生設施"],["Yuweyawata ",705,44551,"廢棄據點玉韋亞瓦塔實驗站"],["Ark Angel",720,44515,"朱諾：第一巡行"],["Underkeep ",725,46345,"王城遺跡永護塔底"]];
 // Where older gear without a shared rule above comes from: [game id ranges, type, short, name, cost]. Checked 2026-12-25
 // item by item range (first and last armor / accessory of every range) at https://www.garlandtools.org/db/#item/<id>;
 // Mistic Memory (i735, dungeon The Meso Terminal) and the unaugmented tomestone sets (no longer obtainable) at
 // https://ffxiv.consolegameswiki.com/wiki/Mistic_Memory_Sallet_of_Fending and .../wiki/Credendum_Circlet_of_Fending .
 // Savage has 零式 in `short` (bis-calc keeps it out of the progression sets). type 'unknown' = never suggested.
 // They label the piece and count in tools/bis-calc. The page's own swap suggestions (route, easier alternatives) skip
 // them, as they did before the sources were known.
 const oldRouteRanges=[
   ['20819-20880,21633-21694,22748-22809,23706-23767,24368-24429','dungeon','副本寶箱','Lv.70 副本','對應裝備寶箱'],
   ['25708-25725,25726-25787,25868-25885,25886-25947,26028-26045,26046-26107,26188-26205,26206-26267,26348-26365,26366-26427,35762,35764,35766,35768,35770,35780,35782,35784,35786,35788','dungeon','副本寶箱','Lv.71～79 副本','對應裝備寶箱'],
   ['26915-26934,28209-28270,29339-29400,33500-33561','dungeon','副本寶箱','Lv.80 副本','對應裝備寶箱'],
   ['34155-34174,34175-34229,34305-34324,34325-34379,34455-34474,34475-34529,34810-34829,43622,43624,43626,43643,43645,43647','dungeon','副本寶箱','Lv.81～89 副本','對應裝備寶箱'],
   ['37166-37227','dungeon','副本寶箱','Lv.90 副本','對應裝備寶箱'],
   ['42067-42088,42089-42143','dungeon','副本寶箱','Lv.91～99 副本','對應裝備寶箱'],
   ['42549-42568,47108-47162','dungeon','副本寶箱','Lv.100 副本','對應裝備寶箱'],
   ['20881-20921,22810-22850,24430-24470','oldraid','24 人副本','Lv.70 24 人副本','副本寶箱'],
   ['33572-33596','oldraid','24 人副本','Lv.80 24 人副本','副本寶箱'],
   ['37131-37165,39089-39123,40897-40931','oldraid','24 人副本','Lv.90 24 人副本','副本寶箱'],
   ['46860-46894','oldraid','24 人副本','Lv.100 24 人副本・第二巡行','副本寶箱'],
   ['19437-19498','oldraid','歐米茄普通','Lv.70 歐米茄・第 1 期普通難度','普通難度代幣兌換'],
   ['21571-21632','oldraid','歐米茄普通','Lv.70 歐米茄・第 2 期普通難度','普通難度代幣兌換'],
   ['23644-23705','oldraid','歐米茄普通','Lv.70 歐米茄・第 3 期普通難度','普通難度代幣兌換'],
   ['34965-35019','oldraid','萬魔殿邊境普通','萬魔殿邊境之獄普通難度','普通難度代幣兌換'],
   ['37876-37930','oldraid','萬魔殿煉獄普通','萬魔殿煉獄篇普通難度','普通難度代幣兌換'],
   ['19359-19374,19375-19436','oldraid','歐米茄零式','Lv.70 歐米茄零式・第 1 期','寶箱或對應斷章'],
   ['21493-21508,21509-21570','oldraid','歐米茄零式','Lv.70 歐米茄零式・第 2 期','寶箱或對應斷章'],
   ['23573,23566-23572,23574-23643,27387-27388,39568-39569','oldraid','歐米茄零式','Lv.70 歐米茄零式・第 3 期','寶箱或對應斷章'],
   ['26945-26946','oldraid','伊甸覺醒零式','伊甸覺醒篇零式','寶箱或對應斷章'],
   ['38091-38092','oldraid','萬魔殿零式','萬魔殿煉獄篇零式','寶箱或對應斷章'],
   ['40165-40184,43662','oldraid','萬魔殿零式','萬魔殿天獄篇零式','寶箱或對應斷章'],
   ['41679-41698,44243-44244','oldraid','異聞零式','詩學武器＋異聞迷宮零式的強化材料','強化材料要用異聞迷宮零式的獎勵兌換'],
   ['19771-19786,19787-19806,20943-20958,21477-21492,22852-22867,23550-23565,24472-24487,27597-27611,27614-27633,28271-28288,29002-29019,30086-30087,30597-30614,32258-32275,33482-33499,34925-34944,34945-34964,36923-36942,37856-37875,39124-39143,39940-39959,41033-41052,42773-42794,44696-44717,46454-46475','extreme','極本兌換','對應的極本','武器箱或圖騰兌換，數量依部位'],
   ['30142-30226','extreme','極本兌換','對應的極本','通關獎勵 ×3 兌換'],
   ['39960-40014','oldraid','萬魔殿天獄普通','萬魔殿天獄篇普通難度','普通難度代幣兌換'],
   ['20959-20974,39164-39183,43642,43663,44721-44742','ultimate','絕本通關後','對應的絕本','通關圖騰 ×1'],
   ['22868-22883','ultimate','絕神兵通關後','絕神兵破壞作戰','通關圖騰 ×1'],
   ['21399-21414,21415-21476,23472-23487,23488-23549,27385-27386,27389-27390,29259-29276,29277-29338,32498-32515,32516-32577,35761,35771,35779,35789,36613-36614,38006-38025,38026-38080,40090-40109,40110-40164,43630,43631,43632,43651,43652,43653','poetics','詩學','舊神典石裝備・詩學兌換','詩學數量依部位，請看物品的取得資訊'],
   ['19281-19296,19297-19358','poetics','狩獵／詩學','舊神典石裝備・詩學／狩獵兌換','數量依部位，請看物品的取得資訊'],
   ['25388-25405,25406-25467,34850-34869,34870-34924,42696-42717,42718-42772','poetics','狩獵兌換','狩獵任務的戰利品兌換','數量依部位，請看物品的取得資訊'],
   ['23231-23246,23247-23308,24910-24925,24926-24987,28381-28398,30508-30525,30526-30587,33359-33376,33377-33438,36718-36737,36738-36792,39012-39031,39032-39086,40820-40839,40840-40894','upgrade','強化兌換','製作裝強化','原本的製作裝換成票據，再加強化材料兌換'],
   ['25218-25235,25236-25320,33947-34041,34042-34061,36015-36024,36643,36644-36648,36649,36650-36654,41808-41809,42569-42590,42591-42695,43178-43187,43188,43189-43193,43194,43195-43199','tokens','職業裝','職業任務裝','解完職業任務後可向 NPC 購買'],
   ['24675-24690','relic','優雷卡武器','禁地優雷卡・武器任務','依武器階段；要在優雷卡收集素材'],
   ['30228-30245,30767-30802','relic','義武任務','博茲雅・義軍武器（未完成階段）','依目前任務進度'],
   ['22977-22992,27379-27380,35759,35777,39184-39203,39204-39223,43635,43636,43637,43656,43657,43658','field','深層迷宮','深層迷宮・武器兌換','要反覆打深層迷宮才換得到'],
   ['19203-19218,19219-19280,21321-21336,21337-21398,23394-23409,23410-23471,25468-25485,25486-25547,27381-27382,27383-27384,29179-29196,29197-29258,32418-32435,32436-32497,35095-35114,35115-35169,37931-37950,37951-38005,40015-40034,40035-40089','unknown','已換不到','舊神典石裝・未強化版','遊戲內已經沒有兌換，只剩以前換到的；直接換強化版'],
   ['41081','unknown','限定贈品','限定贈品','不是遊戲內可以固定取得的裝備'],
 ].flatMap(([ids,type,short,name,cost])=>{const r={type,short,name,cost};return ids.split(',').map(x=>{const [a,b]=x.split('-').map(Number);return [a,b||a,r]})}).sort((a,b)=>a[0]-b[0]);
 function oldRangeRoute(id){
  id=Number(id);let lo=0,hi=oldRouteRanges.length-1;
  while(lo<=hi){const m=lo+hi>>1,x=oldRouteRanges[m];if(id<x[0])hi=m-1;else if(id>x[1])lo=m+1;else return {...x[2]}}
  return null;
 }
 // v1 :2095
 const recipeResultJobs=data.recipeResults||{};
 // v1 :2689
 const tomeCost={武器:'500 亞拉戈數理神典石＋通用規格神典石 v2.0',頭:'495 亞拉戈數理神典石',身體:'825 亞拉戈數理神典石',手:'495 亞拉戈數理神典石',腿:'825 亞拉戈數理神典石',腳:'495 亞拉戈數理神典石',耳環:'375 亞拉戈數理神典石',項鍊:'375 亞拉戈數理神典石',手鐲:'375 亞拉戈數理神典石',戒指:'375 亞拉戈數理神典石'};
 // v1 :3255
 const comparedGearStats=['d','w','c','t','h','n','s','p'];
 // v1 :3256
 // 搜尋用的字串（裝備名稱、配裝名稱的搜尋框都用它比）：全形轉半形（NFKC，也把相容字收成一般字）、小寫、去掉空白和
 // 不可見字元；繁簡同一個字收成同一個字形（只收裝備名稱用到的字），所以打「信条」「信條」「 信 條 」都找得到「信條」。
 const VARIANT_T='敵禦強癒詠準環褲長擊襲項墜頭護劍戰國亞鎧鐲舊傳爾槍導馬風龍軍騎羅蘭聖禮綠鍊飾軟淵鬥總復興繼業書鵑脛潛鋼銀寬憶鎖邊儀輪紅衛條級脈決靈員術間絕鋒歐雙學虛鑽鐮圓葉無獄維鐵剎選黃華園夾輕歷茲砲奧墮帶輝淨門贊煉韋霧館遊漢矽願聯恆襯闊涼筆獵豐異籠盤鈦緊極寶纏優雲銅鳶獅夢藍眾譜納鈀烏鏈鷲錳斷飛讀鉻複盜義裝隕簷隱辯鉍賽機俠殘蠻鱷驚滿統絹鏡艷織銃鉬蓮單髮嚴釘時惡奪醫針擺點終跡蒼煬釕獰創劃蹟鋁鋰鱗屬雞師驅細會緋貝鈷鎢齒彎錫經缽鑞獸錘須湧繭鋯絨陽飄櫚諾懶島畫嗶嘰勞綢絳衝備懼陣豎馭詩預襪鬚論紵賊圖鋸蓋監訓斬瑪誠設開說來獨綁堅賢記見壞頓團鬆岡腳於紋鳥燈麗靜繪錐悅後氈躍負榮頰譽壘寧顯獲騰殺當趕撫櫃傭療禍澤蘇頂淺實迴銳發觀鯨魯瘡燒轉歡艦顱傷對氣煥執罰畢規勝戀樹綱齊瓔鷹鵲魚薔傑輦倫驟絲蘊惻憫敗擔紗爭進積憤膽艱災樂離連燭編諫藝緞翹運遠壽動櫸彈貫齋渾額曉識鍛標摺緩領陸鴉懲盡亂語薩製達橢農遼嘯搖勁陰鮮兒剋懷庫偉參徹種釋塵萬辭凱視覺圍鎬狹朧審閃約縧絛绦剣竜',VARIANT_S='敌御强愈咏准环裤长击袭项坠头护剑战国亚铠镯旧传尔枪导马风龙军骑罗兰圣礼绿链饰软渊斗总复兴继业书鹃胫潜钢银宽忆锁边仪轮红卫条级脉决灵员术间绝锋欧双学虚钻镰圆叶无狱维铁刹选黄华园夹轻历兹炮奥堕带辉净门赞炼韦雾馆游汉硅愿联恒衬阔凉笔猎丰异笼盘钛紧极宝缠优云铜鸢狮梦蓝众谱纳钯乌链鹫锰断飞读铬复盗义装陨檐隐辩铋赛机侠残蛮鳄惊满统绢镜艳织铳钼莲单发严钉时恶夺医针摆点终迹苍炀钌狞创划迹铝锂鳞属鸡师驱细会绯贝钴钨齿弯锡经钵镴兽锤须涌茧锆绒阳飘榈诺懒岛画哔叽劳绸绛冲备惧阵竖驭诗预袜须论纻贼图锯盖监训斩玛诚设开说来独绑坚贤记见坏顿团松冈脚于纹鸟灯丽静绘锥悦后毡跃负荣颊誉垒宁显获腾杀当赶抚柜佣疗祸泽苏顶浅实回锐发观鲸鲁疮烧转欢舰颅伤对气焕执罚毕规胜恋树纲齐璎鹰鹊鱼蔷杰辇伦骤丝蕴恻悯败担纱争进积愤胆艰灾乐离连烛编谏艺缎翘运远寿动榉弹贯斋浑额晓识锻标折缓领陆鸦惩尽乱语萨制达椭农辽啸摇劲阴鲜儿克怀库伟参彻种释尘万辞凯视觉围镐狭胧审闪约条条条剑龙';
 const VARIANT=new Map(Array.from(VARIANT_T,(c,i)=>[c,VARIANT_S[i]]));
 function searchKey(s){return Array.from(String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g,''),c=>VARIANT.get(c)||c).join('')}
 function equalGearStats(a,b){return !!(a&&b&&comparedGearStats.every(k=>(a[k]||0)===(b[k]||0)))}
 // v1 :3257
 function keptGear(row){return row?.choice==='keep'||row?.choice==='skip'}
 // v1 :2690
 function blankPlan(){return {pieces:{},panel:{},prices:{}}}
 // v1 :2887
 function gearKind(k){return k==='左戒'||k==='右戒'?'戒指':k}
 // v1 :2752
 const ratePct=n=>(n/10).toFixed(1)+'%';
 // v1 :2824
 const fmt=n=>new Intl.NumberFormat('zh-TW').format(n);
 // v1 :3908
 function routePct(a,b){return b?100*(a/b-1):0}
 // v1 :3909
 function routeSigned(x,digits=2){const v=Number(x.toFixed(digits));return (v>0?'+':v<0?'−':'±')+Math.abs(v).toFixed(digits)+'%'}
 // v1 :3914
 function pctSign(x,digits=2){const v=Number(x.toFixed(digits));return v>0?1:v<0?-1:0}
 // v1 :3521
 function personalCountMelds(a=[],b=[]){return Array.from({length:Math.max(a.length,b.length)},(_,i)=>+(+a[i]||0)!==+(+b[i]||0)).filter(Boolean).length}
 // v1 :3526
 // ---- GCD route (v2): reach the target GCD first, then the highest single-hit estimate. ----
 // Relic re-allocation, materia and gear swaps are searched together. Every GCD / score goes through setMetrics
 // (meal included). Scores within ROUTE_TIE count as equal and the route with fewer changes wins; a route that needs
 // a level 4+ source is only preferred over an easier one when it is ROUTE_EASY better.
 const NO_STATS=Object.freeze({});
 const ROUTE_TIE=.0005,ROUTE_EASY=.005;
 // Synced duties: gear at or under the cap keeps its materia, so it can beat a higher piece that is synced down
 // even with a little less main stat. Such gear enters the route when its main stat is at least this share of the
 // current piece's and a single swap at the same speed already scores higher (added after the v1 port).
 const ROUTE_MELD_MAIN=.95,ROUTE_MELD_KEEP=2;
 // Easier alternatives ("更好拿的平替"): a piece from an easier source that, with its best materia, keeps the in-duty
 // GCD and loses at most ALT_MAX_LOSS of single-hit damage. At most ALT_PER_SLOT per slot.
 const ALT_MAX_LOSS=.005,ALT_PER_SLOT=3;
 // v1 :3527
 let ROUTE_BEAM=3,ROUTE_OPT=2,ROUTE_FINAL=3;
 // Most beam keys kept after one slot. Above it nearby speed totals share a key (wider speed buckets), so a target that
 // needs many speed materia cannot blow the search up to thousands of states (added after the v1 port).
 const ROUTE_KEYS=200;
 // After tidying, search once more from the result: catches better mixes that move speed across several slots at once
 // (5% of sampled routes instead of 13.5% still improve when re-run), but doubles the route time. Off for now.
 const ROUTE_AGAIN=false;
 // v1 :3528
 const routeLevelNames=['已持有','容易','每週','副本','做新光武','絕本・零式・地圖'];
 // v1 :3529
 const ROUTE_NEED={'24 人副本':'要打 24 人副本',滅暗雲:'要打滅暗雲',強化兌換:'要換強化材料',職業裝:'要解職業任務',狩獵兌換:'要打狩獵',深層迷宮:'要打深層迷宮',已換不到:'已經換不到',限定贈品:'不能固定取得'};
 const routeLevelByType={market:1,tokens:2,poetics:2,upgrade:2,dungeon:3,extreme:3,relic:4,oldraid:5,raid:5,ultimate:5,field:5};
 // v1 :3538
 function routeVector(v){return comparedGearStats.map(k=>v?.[k]||0)}
 // v1 :3539
 function routeValues(vec){return Object.fromEntries(comparedGearStats.map((k,i)=>[k,vec[i]]))}
 // v1 :3540
 function routeAddVec(a,b){return a.map((x,i)=>x+b[i])}
 // v1 :3846
 // Main route plus "how to get it" alternatives. Cached per gear, target, meal and exclusions.
 // The search is a generator so the page can run it in ~40 ms slices (routeRun) and stay responsive;
 // routeDrain runs it to the end in one go (tests, already-cached data).
 function routeDrain(gen){let r;do{r=gen.next()}while(!r.done);return r.value}
 // v1 :1645
 // Exact meal IDs and quality decoded from the source's v2 share links.
 // Stat percentages/caps verified against the game Item/ItemAction/ItemFood tables.
 const cruiserMealData={"46002":["甜瑪黛茶",[[27,8,113],[3,8,196],[45,8,68]],[[27,10,142],[3,10,246],[45,10,85]]],"46003":["高級瑪黛茶餅乾",[[44,8,113],[3,8,196],[27,8,68]],[[44,10,142],[3,10,246],[27,10,85]]],"46006":["圖拉爾沙拉",[[46,8,113],[3,8,196],[22,8,68]],[[46,10,142],[3,10,246],[22,10,85]]],"46007":["烤乳酪莫雷特",[[27,8,113],[3,8,196],[46,8,68]],[[27,10,142],[3,10,246],[46,10,85]]]};
 // v1 :1649
 const mealStatKeys={6:'p',19:'n',22:'h',27:'c',44:'t',45:'s',46:'s'};
 // v1 :1698
 const mealSig=meal=>(meal?.stats||[]).filter(([id])=>mealStatKeys[id]).map(([id])=>id).join('-');
 // v1 :1651-1656
 function foodById(id,hq=true){
  const key=id+':'+hq;if(foodCache.has(key))return foodCache.get(key);
  const f=rnFoodData.foods[id],c=cruiserMealData[id];
  const value=f?{id:Number(id),name:f[0]+(hq?' HQ':''),il:f[1],stats:hq?f[2]:c?.[1]||f[2]}:null;
  foodCache.set(key,value);return value;
 }
 // v1 :1664-1675
 function cruiserMeal(code){
  if(!code)return null;
  if(cruiserMealCodes.has(code))return cruiserMealCodes.get(code);
  const alphabet='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let packed=0n;
  for(const c of code){const n=alphabet.indexOf(c);if(n<0)return null;packed=packed*62n+BigInt(n);}
  if(packed%4n!==2n)return null;
  packed/=352n;
  const id=Number(packed%100000n),hq=!!(packed/100000n%2n),meal=cruiserMealData[id];
  const value=meal?{id,name:meal[0]+(hq?' HQ':''),stats:meal[hq?2:1]}:null;
  cruiserMealCodes.set(code,value);return value;
 }
 // v1 :6179-6182
 function buildCode(b){
  const bytes=new TextEncoder().encode(JSON.stringify(b));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 }
 // v1 :6183-6187
 function readBuildCode(raw){
  const code=String(raw).trim().replace(/^.*#(?:rn-bis|b)=/,'').replace(/^RN-BiS:/,'');
  if(!/^[A-Za-z0-9_-]{1,5500}$/.test(code))return null;
  if(code[0]===SHORT_MARK)return readShortCode(code);
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}
 }
 // ---- Short build code (format 2, added 2026-12-19): the same {v:1,...} set in about 55 characters instead of ~650,
 // so a share address (bis-set.html#b=<code>) fits in 120 characters. #rn-bis= and RN-BiS: carry it too; it starts with "2",
 // which a format-1 code (base64 of '{"v":1') never does, so readBuildCode tells them apart and old links keep working.
 // buildCode (format 1) is unchanged: saved sets, comparisons and the frozen parity hashes still use it.
 // The tables below are append-only: an index once written must mean the same duty / job / materia forever.
 // Layout (bits, most significant first): TC patch 4 (index in TC_PATCHES; 15 = 8 more bits), duty 4, job 5, goal 2 (+5 for a built-in set index), target GCD 1 (+7),
 // name 1 (+8 byte count + UTF-8), every slot of the job 1 (else slot count 4 + one bit per slot), wide ids 1, choices 1,
 // top grade 4, all-top 1, relics 1, then per piece: item id as a step from the previous piece's id (first piece: from 0):
 // 2-bit class, then sign 1 + 6 / 10 / 13 bits, or class 3 = the id itself in 16 bits (20 if wide); choice 2 (if any), materia: 1 bit (any?) then count-1 in 3 bits, each materia
 // stat 3, and unless all materia are the top grade (else the header adds a second grade 4): 1 bit (top?), then
 // 1 bit (second?), then the grade in 4 bits only for a third grade;
 // then, if the set has any relic allocation (relics 1 in the header), 1 bit per piece and, when set, either an order
 // (mode 0: three stats, 3 bits each) or points (mode 1: for each of the job's relic stats in order, 1 bit (has points) + value 8; the stats object
 // must list exactly those stats in that order, as relicConfig makes it).
 // A set with a shared reference (base) has no short form: shortCode returns null and the caller uses buildCode.
 // TC (繁中服) patches a set was made under: append-only. A set without tv was made before sets carried one; it reads
 // as TC_FIRST_PATCH, the patch the site's sets were computed for when versions were added (2026-12-19).
 // Slots as every page lists them, as the game's character screen does: weapon, then shield (paladins), then armour
 // and accessories. Display only: set codes keep their own slot order (slotOrder in context()), so codes stay valid.
 const SLOT_VIEW=['武器','盾牌','頭','身體','手','腿','腳','耳環','項鍊','手鐲','左戒','右戒'];
 const TC_PATCHES=['7.0','7.1','7.2','7.3','7.4','7.5','7.6','7.7','7.8','7.9'],TC_FIRST_PATCH='7.3';
 const TC_PATCH=[data.tcPatch,dutyConfig.tc?.patch].find(p=>TC_PATCHES.includes(p))||TC_FIRST_PATCH;  // the patch the built-in sets are for
 // The TC patch notes page for a 7.x patch (dawntrail).
 const tcPatchURL=p=>'https://www.ffxiv.com.tw/web/special/dawntrail/patch_'+String(p).replace('.','_')+'/';
 const buildPatch=b=>TC_PATCHES.includes(b?.tv)?b.tv:TC_FIRST_PATCH;
 const jobSlotCount=j=>j==='PLD'?12:11;
 const SHORT_MARK='2',SHORT_DUTIES=['ucob','uwu','tea','dsr','top','fru','cruiser'];
 const SHORT_JOBS=['PLD','WAR','DRK','GNB','WHM','SCH','AST','SGE','MNK','DRG','NIN','SAM','RPR','VPR','BRD','MCH','DNC','BLM','SMN','RDM','PCT'];
 const SHORT_STATS=['','n','p','h','c','t','s','sm'],SHORT_CHOICES=['','keep','skip'];
 const stoneStat=z=>z[0]==='s'?(z[6]==='magic'?'sm':'s'):z[0];
 const stoneByStat=new Map();
 for(const [id,z] of Object.entries(stones))if(+id>0&&SHORT_STATS.includes(stoneStat(z)))stoneByStat.set(stoneStat(z)+':'+z[2],+id);
 // A relic allocation the short form can carry: null, three stats in order, or points 0-255 over the job's relic stats.
 const shortRelicAttrs=j=>tankJob(j)?['c','t','s','n','h']:['c','t','h','s'];
 const shortRelicOk=(q,j)=>q===null||(Array.isArray(q)?q.length===3&&q.every(k=>SHORT_STATS.indexOf(k)>0):!!q&&typeof q==='object'&&Object.keys(q).join()===shortRelicAttrs(j).join()&&Object.values(q).every(v=>Number.isInteger(v)&&v>=0&&v<256));
 // ---- Set names (站主 2026-12-19): at most NAME_MAX characters and no web address, so a shared set's name cannot carry an
 // advert or a phishing link. The rule is the worker's (api/bis-builds.js nameProblem, work/bis-sync-backend-20261219
 // 3f1795f + 1108047), copied here: the same steps, the same top-level domains, the same messages (400 code bis_name);
 // shared samples: api/tests/fixtures/bis-names.json. Change both sides and the samples together.
 // Control characters and outer spaces out, then count characters ([...name]: a Chinese character, a letter or an emoji
 // is 1). Before looking for an address: NFKC, lower case, 。 and ｡ read as ., no spaces around a dot.
 const NAME_MAX=32,NAME_URL_MSG='配裝名稱不能包含網址',NAME_LONG_MSG='配裝名稱最多 '+NAME_MAX+' 字',NAME_URL_HIDDEN='（網址已隱藏）';
 const NAME_TLD='com|net|org|edu|gov|tw|io|gg|cc|me|ly|co|app|dev|xyz|link|info|jp|cn|hk|kr|us|uk|top|site|shop|online|club|live|tv|to|so|be|in|ru|biz|pro|fun|vip|win|page|blog|store|tech|ai|ee|gl|sh|icu|bet|asia|tk|ml|ga|cf|gq';
 const NAME_URLISH=[/https?:/,/:\/\//,/www\./,new RegExp('[a-z0-9][a-z0-9-]*\\.(?:'+NAME_TLD+')(?![a-z])'),/\d{1,3}(?:\.\d{1,3}){3}/];
 const nameTrim=raw=>typeof raw==='string'?raw.replace(/[\u0000-\u001f\u007f]/g,'').trim():'';
 const nameFlat=name=>name.normalize('NFKC').toLowerCase().replace(/[。｡]/g,'.').replace(/\s*\.\s*/g,'.');
 const nameHasUrl=raw=>{const f=nameFlat(nameTrim(raw));return NAME_URLISH.some(re=>re.test(f))};
 // '' when the name may be kept, else the message to show (the worker's error text).
 function nameProblem(raw){
  const name=nameTrim(raw);
  if([...name].length>NAME_MAX)return NAME_LONG_MSG;
  return nameHasUrl(name)?NAME_URL_MSG:'';
 }
 // Showing a name kept before the rule (or brought by a link): each word with an address becomes （網址已隱藏）. For
 // showing only: never send it as the name (the person renames it first; the worker would take it without them knowing).
 function cleanName(raw,fallback='配裝'){
  let t=nameTrim(raw);
  if(nameHasUrl(t)){
   const words=nameFlat(t).split(/(\s+)/);
   t=words.map(w=>/\S/.test(w)&&NAME_URLISH.some(re=>re.test(w))?NAME_URL_HIDDEN:w).join('').replace(/（網址已隱藏）(?:\s*（網址已隱藏）)+/g,NAME_URL_HIDDEN).trim();
  }
  return t||fallback;
 }
 const shortDefaultName=(d,j)=>DUTIES[d][0]+'・'+profiles[j].name+'（分享）';
 // The hash of a share address: b=<short code>, or rn-bis=<format-1 code> for a set without a short form.
 function shareHash(b,{name=false}={}){const s=shortCode(b,{name});return s?'b='+s:'rn-bis='+buildCode(b)}
 // A code to paste (RN-BiS:...): the short form with the name, else format 1.
 function pasteCode(b){return 'RN-BiS:'+(shortCode(b,{name:true})||buildCode(b))}
 const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 function shortCode(b,{name=false}={}){
  const d=SHORT_DUTIES.indexOf(b?.d),j=SHORT_JOBS.indexOf(b?.j);
  if(!b||b.v!==1||d<0||j<0||b.base||!Array.isArray(b.p)||!b.p.length||b.p.length>15)return null;
  const bits=[];const put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push(Math.floor(v/2**i)%2);};
  let goal,index=0;
  if(b.r===b.d+'-generic-v1'){goal=3;index=31;}
  else if(b.r){index=presetsFor(b.d)[b.j]?.findIndex(x=>x.key===b.r)??-1;if(index<0||index>30)return null;goal=3;}
  else if(b.g==='author'||b.g==='sync')goal=b.g==='author'?0:1;
  else{const m=/^preset:([1-9]\d?)$/.exec(b.g||'');if(!m||+m[1]>31)return null;goal=2;index=+m[1];}
  const rows=[...b.p].sort((x,y)=>x[0]-y[0]);
  if(rows.some((r,i)=>!Array.isArray(r)||r.length!==5||!Number.isInteger(r[0])||r[0]<0||r[0]>14||(i&&rows[i-1][0]===r[0])||!shortRelicOk(r[3],b.j)||!SHORT_CHOICES.includes(r[4])||!Number.isSafeInteger(r[1])||r[1]<0||r[1]>=2**20||!Array.isArray(r[2])||r[2].length>7))return null;
  const count=Math.max(...rows.map(r=>r[0]))+1;
  const melds=rows.flatMap(r=>r[2].map(Number));
  if(melds.some(id=>!Number.isSafeInteger(id)||id<0||(id!==0&&!stones[id])))return null;
  const grades=melds.filter(Boolean).map(id=>stones[id][2]),top=grades.length?Math.max(...grades):12,allTop=grades.every(x=>x===top);
  const lower=grades.filter(x=>x!==top),second=lower.length?[...new Set(lower)].sort((x,y)=>lower.filter(g=>g===y).length-lower.filter(g=>g===x).length||y-x)[0]:0,wide=rows.some(r=>r[1]>=2**16),choices=rows.some(r=>r[4]);
  // The name travels only when asked for and when it is not the name the reader would make up anyway.
  const nameBytes=name&&typeof b.n==='string'&&b.n.trim()&&b.n.trim()!==shortDefaultName(b.d,b.j)?new TextEncoder().encode(b.n.trim().slice(0,48)):null;
  if(nameBytes&&nameBytes.length>255)return null;
  const c=b.c?Math.round(+b.c*100)-175:-1;if(b.c&&!(c>=0&&c<128))return null;
  const tv=TC_PATCHES.indexOf(buildPatch(b));if(tv<15)put(tv,4);else{put(15,4);put(tv-15,8);}
  put(d,4);put(j,5);put(goal,2);if(goal>=2)put(index,5);
  put(c>=0?1:0,1);if(c>=0)put(c,7);
  put(nameBytes?1:0,1);if(nameBytes){put(nameBytes.length,8);for(const x of nameBytes)put(x,8);}
  const full=rows.length===jobSlotCount(b.j)&&count===rows.length;put(full?1:0,1);
  if(!full){put(count,4);for(let i=0;i<count;i++)put(rows.some(r=>r[0]===i)?1:0,1);}
  const relics=rows.some(r=>r[3]!==null);
  put(wide?1:0,1);put(choices?1:0,1);put(top,4);put(allTop?1:0,1);if(!allTop)put(second,4);put(relics?1:0,1);
  let prevId=0;
  for(const r of rows){
   const step=r[1]-prevId,size=Math.abs(step),cls=size<64?0:size<1024?1:size<8192?2:3;prevId=r[1];
   put(cls,2);if(cls<3){put(step<0?1:0,1);put(size,[6,10,13][cls]);}else put(r[1],wide?20:16);
   if(choices)put(SHORT_CHOICES.indexOf(r[4]),2);
   put(r[2].length?1:0,1);if(r[2].length)put(r[2].length-1,3);
   for(const raw of r[2]){
    const id=Number(raw),z=id?stones[id]:null,s=z?SHORT_STATS.indexOf(stoneStat(z)):0;if(s<0)return null;
    put(s,3);if(z&&!allTop){put(z[2]===top?1:0,1);if(z[2]!==top){put(z[2]===second?1:0,1);if(z[2]!==second)put(z[2],4);}}
   }
   if(relics){
    const q=r[3];put(q?1:0,1);
    if(Array.isArray(q)){put(0,1);for(const k of q)put(SHORT_STATS.indexOf(k),3);}
    else if(q){put(1,1);for(const v of Object.values(q)){put(v?1:0,1);if(v)put(v,8);}}
   }
  }
  while(bits.length%8)bits.push(0);
  const bytes=[];for(let i=0;i<bits.length;i+=8)bytes.push(bits.slice(i,i+8).reduce((a,x)=>a*2+x,0));
  const out=SHORT_MARK+b64url(bytes);
  // Only hand out a code that reads back to the same set (same goal, pieces and materia).
  const back=readShortCode(out);
  const same=back&&back.tv===buildPatch(b)&&back.d===b.d&&back.j===b.j&&back.c===(b.c||'')&&buildGoal(back)===buildGoal(b)&&
   JSON.stringify(back.p)===JSON.stringify(rows.map(r=>[r[0],r[1],r[2].map(Number),r[3],r[4]]));
  return same?out:null;
 }
 function readShortCode(code){
  let bytes;try{bytes=Uint8Array.from(atob(code.slice(1).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}catch{return null}
  let pos=0;const total=bytes.length*8;
  const get=n=>{if(pos+n>total)throw new RangeError('short code ends early');let v=0;for(let i=0;i<n;i++,pos++)v=v*2+((bytes[pos>>3]>>(7-(pos&7)))&1);return v;};
  try{
   let tvi=get(4);if(tvi===15)tvi+=get(8);const tv=TC_PATCHES[tvi];if(!tv)return null;
   const d=SHORT_DUTIES[get(4)],j=SHORT_JOBS[get(5)];if(!d||!j||!DUTIES[d]||!profiles[j])return null;
   const goal=get(2),index=goal>=2?get(5):0;
   let g='author',r='';
   if(goal===1)g='sync';
   else if(goal===2)g='preset:'+index;
   else if(goal===3){if(index===31)r=d+'-generic-v1';else{const p=presetsFor(d)[j]?.[index];if(!p)return null;r=p.key;}}
   const c=get(1)?((get(7)+175)/100).toFixed(2):'';
   let n='';
   if(get(1)){const len=get(8),nb=new Uint8Array(len);for(let i=0;i<len;i++)nb[i]=get(8);n=new TextDecoder('utf-8',{fatal:true}).decode(nb).trim().slice(0,48);}
   if(!n)n=shortDefaultName(d,j);
   const full=get(1),count=full?jobSlotCount(j):get(4),present=[];for(let i=0;i<count;i++)present.push(full?1:get(1));
   const wide=get(1),choices=get(1),top=get(4),allTop=get(1),second=allTop?0:get(4),relics=get(1),p=[];let prevId=0;
   for(let i=0;i<count;i++){
    if(!present[i])continue;
    const cls=get(2);let id;
    if(cls<3){const neg=get(1),size=get([6,10,13][cls]);id=prevId+(neg?-size:size);}else id=get(wide?20:16);
    if(id<0)return null;prevId=id;
    const choice=choices?SHORT_CHOICES[get(2)]:'';if(choice===undefined)return null;
    const k=get(1)?get(3)+1:0,m=[];
    for(let x=0;x<k;x++){
     const s=SHORT_STATS[get(3)];
     if(s===undefined)return null;
     if(!s){m.push(0);continue;}
     const gr=allTop||get(1)?top:get(1)?second:get(4);
     const sid=stoneByStat.get(s+':'+gr);if(!sid)return null;m.push(sid);
    }
    let q=null;
    if(relics&&get(1)){
     if(!get(1)){q=[];for(let x=0;x<3;x++){const k=SHORT_STATS[get(3)];if(!k)return null;q.push(k);}}
     else{q={};for(const k of shortRelicAttrs(j))q[k]=get(1)?get(8):0;}
    }
    p.push([i,id,m,q,choice]);
   }
   return p.length?{v:1,d,j,n,g,r,c,p,tv}:null;
  }catch{return null}
 }
 // v1 :2214
 function verifiedTwGear(g){return !!g&&!g.simulated&&!g.unverifiedTw&&tcAllowed(g)&&/[\u3400-\u9fff]/.test(g.n)}
 // v1 :2581-2584
 function followsGraduationSockets(current,next,ref){
  return (next||[]).every((id,i)=>!id||id===((current||[])[i]||0)||(!current?.[i]&&id===ref?.melds?.[i]))&&
   (current||[]).every((id,i)=>!id||id===next?.[i]);
 }
 // v1 :3838-3841
 // Highest score wins; scores within ROUTE_TIE count as equal and the route with fewer changes wins.
 function routePick(list){
  const best=Math.max(...list.map(r=>r.metrics.score));
  return list.filter(r=>r.metrics.score>=best*(1-ROUTE_TIE)).sort((x,y)=>x.steps.length-y.steps.length||(x.changes||0)-(y.changes||0)||(x.maxLevel||0)-(y.maxLevel||0)||y.metrics.score-x.metrics.score)[0];
 }
 // v1 :3842
 function routeSig(r){return r?.steps?.map(s=>s.key+':'+(s.edit.melds||[]).join('.')+':'+JSON.stringify(s.edit.gear.relicConfig||null)).sort().join('|')||''}
 // v1 :1078-1093
 function presetsFor(d){
  const sets=d==='tea'?teaPresets:extraDutyPresets[d]||{};
  if(!marketAlternatives[d])return sets;
  if(!expandedPresets.has(d)){
   const expanded={...sets};
   for(const [j,alt] of Object.entries(marketAlternatives[d])){
    const [i,weapon,...rest]=alt,base=sets[j]?.[i];if(!base)continue;
    const shield=j==='PLD'?rest.shift():null,[delta,oldGcd,newGcd]=rest;
    const slots={...base.slots,武器:{id:weapon,melds:[]},...(shield?{盾牌:{id:shield,melds:[]}}:{})};
    const sourceSet=base.sourceSet||base.name||'原參考配裝',sourceURL=base.sourceURL||(j==='PLD'?'https://xivgear.app/bis/pld/ultimate/tea':'https://xivgear.app/bis/'+j.toLowerCase()+'/ultimate/tea');
    expanded[j]=[...sets[j],{...base,name:'不用刷光武・市場武器',slots,sourceSet,sourceURL,sourceNote:'RN 替代方案：沿用原表防具與飾品，武器（騎士含盾牌）改用市場可買的 HQ。',marketRoute:{delta,oldGcd,newGcd,baseline:i}}];
   }
   expandedPresets.set(d,expanded);
  }
  return expandedPresets.get(d);
 }
 // v1 :6132-6143
 function buildGoal(b){
  if(b.r===b.d+'-generic-v1')return 'sync';
  if(b.r===b.d+'-player-v1')return b.base?.j===b.j&&b.base?.d===b.d?'shared':null;
  if(b.r){
   if(typeof b.r!=='string')return null;
   const i=presetsFor(b.d)[b.j]?.findIndex(x=>x.key===b.r)??-1;
   return i<0?null:i?'preset:'+i:'author';
  }
  if(b.g==='author'||b.g==='sync')return b.g;
  const m=/^preset:([1-9]\d?)$/.exec(b.g);
  return m&&presetsFor(b.d)[b.j]?.[Number(m[1])]?b.g:null;
 }

 // v1 :1123-1131
 function allGearFor(j){
  return allGear.filter(g=>g.jobs?.includes(j)).map(g=>{
   // The special main-stat value in item data is only active inside the Occult Crescent.
   // All targets in this checker are outside. Keep the game's unmodified equipment stats.
   if(occultRaidBase.has(g.id))return occultRaidBase.get(g.id);
   const v=g.mainVariants?.[profiles[j].main];
   return v?{...g,v:v[0],nq:v[1]}:tankJob(j)&&g.tankV?{...g,v:g.tankV,nq:g.tankNq}:g;
  });
 }
 // One job's gear, built once per job and shared by every context (pages keep these objects as their catalog).
 const gearFor=j=>{if(!gearByJob.has(j))gearByJob.set(j,allGearFor(j));return gearByJob.get(j);};
 // One duty + job. Options stand in for what bis-check.html keeps as page state:
 //   pieces    my gear { slot: {gear, melds, choice} }            (v1 plan.pieces)
 //   meal      food object or null, or a function giving it        (v1 activeCruiserMeal(); a page passes its own, read on use)
 //   target    target GCD as '2.42', '' = the reference's GCD      (v1 gcdOverride)
 //   reference {kind:'author'} | {kind:'preset',index} | {kind:'sync'} | {kind:'shared',ref:makePlayerReference(...)}
 //   pool      { slot: [{g}] } candidate gear for duties without an item-level cap (v1 gearOptionsBySlot)
 //   excluded  Set of route keys the player ruled out             (v1 routeExcluded())
 function context({duty,job,pieces={},meal=null,target='',reference=null,pool={},excluded=null}={}){
  if(!supportedDuty(duty))throw new Error('BisCore.context: unknown duty '+duty);
  if(!supportedJob(job))throw new Error('BisCore.context: unknown job '+job);
  const dutyKey=duty,gearJob=job,plan={pieces};
  const ref=reference||{kind:'author'};
  const goalMode=ref.kind==='preset'?(ref.index?'preset:'+ref.index:'author'):ref.kind==='sync'?'sync':ref.kind==='shared'?'shared':'author';
  const gcdOverride=target?String(target):'',gearOptionsBySlot=pool||{},routeRelicMemo=new Map(),routeExclusions=excluded||new Set();
  const activeCruiserMeal=typeof meal==='function'?meal:()=>meal;
  const playerReference=()=>ref.kind==='shared'?ref.ref||null:null;
  const presetTitle=i=>getPresets()[gearJob]?.[i]?.name||'';
  const routeExcluded=()=>routeExclusions;
  const selectedPreset=()=>goalMode.startsWith('preset:')?Number(goalMode.slice(7)):0;
  const labels={d:mainLabel(gearJob),c:'暴擊',h:'直擊',t:'信念',s:magicJob(gearJob)?'詠速':'技速',w:magicJob(gearJob)?'魔攻':'物攻',n:'堅韌',p:'信仰'};
  const slotOrder=['武器','頭','身體','手','腿','腳',...(gearJob==='PLD'?['盾牌']:[]),'耳環','項鍊','手鐲','左戒','右戒'];  // the order in set codes (index = slot); never reorder
  const viewSlots=()=>SLOT_VIEW.filter(k=>slotOrder.includes(k));  // the order every page lists the slots in
  const jobSlots=()=>slotOrder.slice();
  const caps={};
  const cfg=dutyConfig;
  // v1 :1103
  const weaponCaps=(j,d=dutyKey)=>{const cs=cfg.caps[d];return j==='PLD'?cs.單手:[...cs.武器.slice(0,2),magicJob(j)?cs.magicalWeapon:cs.武器[2]];};
  const getPresets=(d=dutyKey)=>presetsFor(d);
  // v1 :1168-1171
  function canMeld(g,idx,id){
   const a=meldData[g.id],z=stones[id];
   return !!(a&&z&&+id>0&&z[1]>0&&idx>=0&&idx<(a[1]?5:a[0])&&g.il>=z[3]&&(z[0]!=='n'||tankJob(gearJob))&&(z[0]!=='p'||healerJob(gearJob))&&(z[0]!=='s'||(z[6]==='magic')===magicJob(gearJob))&&(!z[5]||idx<=a[0]));
  }
  // v1 :1172-1180
  function meldInfo(g,melds=[]){
   const v={...g.v},applied=[],m=meldData[g.id];
   for(let i=0;i<melds.length;i++){
    const id=melds[i];if(!canMeld(g,i,id))continue;
    const [k,n]=stones[id],avail=Math.max(0,(m[3][stoneStats.indexOf(k)]??0)-(v[k]||0)),points=Math.min(n,avail);
    v[k]=(v[k]||0)+points;applied[i]=points;
   }
   return {v,applied};
  }
  // v1 :1181
  function meldedValues(g,melds){return meldInfo(g,melds).v}
  // v1 :2031-2044
  function assess(g,melds=[]){
   if(g.error)return {status:'review',reason:g.error};
   if(g.custom&&!relicKnown(g))return {status:'review',reason:'這把光武的配點每人不同。請到下方核對光武配點。'};
   const [dex,sub,wd]=caps[g.slot];
   if(g.simulated)return {status:'measured',synced:g.v,reason:'同步屬性示例；不是可取得裝備。'};
   if(g.il<=dutyCap()){const synced=meldedValues(g,melds);return {status:'measured',synced,reason:'未降低裝等，魔晶石按裝備本身的上限計入。'}}
   const synced={};
   for(const k of ['d','c','h','t','s','w','n','p'])if(g.v[k])synced[k]=Math.min(g.v[k],k==='d'?dex:k==='w'?(wd||0):sub);
   const mainOK=synced.d===dex&&(!wd||synced.w===wd);
   const good=mainOK&&synced.c===sub&&(synced.t===sub||synced.h===sub)&&!synced.s;
   if(good)return {status:'keep',synced,reason:g.slot==='武器'&&!(synced.h&&synced.t)?'這把可先用，不必為了開荒換；義武仍有第三副屬性可以再優化。':'已達通用同步門檻；是否需要換裝，仍要看整套跟作者 BiS 的差值。'};
   if(!mainOK)return {status:'swap',synced,reason:'同步後主屬性或武器傷害沒到這個部位上限。'};
   return {status:'swap',synced,reason:synced.s?'帶技速，會影響 2.50 目標；如果你本來要打別的 GCD，不要照這版換。':'主屬性已達上限，但暴擊＋信念／直擊沒有雙滿；需要優化再換，並非進本門檻。'};
  }
  // v1 :2048-2093
  function knownOldRoute(g,en){
   const find=(type,short,name,cost)=>({type,short,name,cost});
   const exact={
    35240:find('poetics','狩獵／詩學','舊薩雷安・嘉·拉克莎／拉札漢・維爾梅塔','狩獵任務的戰利品 ×55；也可在拉札漢・喀爾狄恩用原件＋詩學 ×100 強化'),
    35315:find('oldraid','萬魔殿零式','萬魔殿邊境之獄零式','戒指箱，或第 1 頁邊境的斷章 ×4'),
    44816:find('upgrade','強化兌換','九號解決方案・艾蓮涅','永護塔的一類票據 ×7＋永護塔強靈藥 ×2'),
    25623:find('poetics','狩獵／詩學','水晶都・賽櫟／遊末邦・伊爾弗洛伊','狩獵任務的戰利品 ×55；也可用原件＋詩學 ×100 強化'),
    25567:find('poetics','狩獵／詩學','水晶都・賽櫟／遊末邦・伊爾弗洛伊','狩獵任務的戰利品 ×120；亦有原件強化途徑'),
    26954:find('oldraid','伊甸覺醒零式','伊甸覺醒篇零式第 4 層','i470 身體裝備箱，或第 4 頁覺醒的斷章 ×8'),
    26955:find('oldraid','伊甸覺醒零式','伊甸覺醒篇零式・手臂裝備箱','也可用第 2 頁覺醒的斷章 ×6 兌換'),
    26995:find('oldraid','伊甸覺醒零式','伊甸覺醒篇零式・耳部裝備箱','也可用第 1 頁覺醒的斷章 ×4 兌換'),
    27005:find('oldraid','伊甸覺醒零式','伊甸覺醒篇零式・腕部裝備箱','也可用第 1 頁覺醒的斷章 ×4 兌換'),
    25625:find('poetics','狩獵／詩學','水晶都・賽櫟／遊末邦・伊爾弗洛伊','狩獵任務的戰利品 ×55；也可用原件＋詩學 ×100 強化'),
    45171:find('extreme','極永恆黑暗','極永恆黑暗殲滅戰','武器箱，或九號解決方案・瓦赫賽帕兌換')
   };
   if(exact[g.id])return exact[g.id];
   const dungeon=verifiedDungeonGear.find(([prefix,il])=>g.il===il&&en.startsWith(prefix));
   if(dungeon)return find('dungeon','副本寶箱',dungeon[3],'對應裝備寶箱');
   if(/^Resilient /.test(en)&&g.il===710)return find('extreme','極本兌換','九號解決方案・瓦赫賽帕','奇蹟圖騰 ×5');
   if(/^Clouddark /.test(en)&&g.il===730)return find('oldraid','滅暗雲','九號解決方案・瓦赫賽帕','暗雲半魔晶石兌換');
   if(/^Augmented Archeo Kingdom /.test(en)&&g.il===720)return find('upgrade','強化兌換','九號解決方案・艾蓮涅','i710 製作裝換永護塔的一類票據，再用永護塔強靈藥兌換');
   if(/^Augmented Ceremonial /.test(en)&&g.il===750)return find('upgrade','強化兌換','九號解決方案・艾蓮涅','i740 製作裝換永護塔的二類票據，再用永存院強靈藥兌換');
   if(/^Augmented Facet /.test(en)&&g.il===460)return find('upgrade','強化兌換','遊末邦・製作裝強化','i450 中庸裝兌換票據與強化材料');
   if(/^Augmented Deepshadow /.test(en)&&g.il===470)return find('poetics','狩獵／詩學','水晶都／遊末邦・狩獵兌換','部位不同，所需狩獵戰利品不同');
   if(/^YoRHa Type-51 /.test(en)&&g.il===460)return find('oldraid','24 人副本','複製工廠廢墟','副本寶箱');

   if(/^Edencall /.test(en)&&g.il===480)return find('oldraid','伊甸共鳴普通','伊甸共鳴篇普通難度','普通難度代幣兌換');
   if(/^Edenchoir /.test(en)&&[500,505].includes(g.il))return find('oldraid','伊甸共鳴零式','伊甸共鳴篇零式','寶箱或對應斷章');
   if(/^Edenmete /.test(en)&&g.il===510)return find('oldraid','伊甸再生普通','伊甸再生篇普通難度','普通難度代幣兌換');
   if(/^Edenmorn /.test(en)&&[530,535].includes(g.il))return find('oldraid','伊甸再生零式','伊甸再生篇零式','寶箱或對應斷章');
   if(/^Ultimate /.test(en)&&g.il===475)return find('ultimate','絕亞通關後','水晶都・莫雯商會的商人','須先通關絕亞，再以機神城圖騰 ×1 兌換');
   if(/^Ultimate /.test(en)&&g.il===605)return find('ultimate','絕龍詩通關後','舊薩雷安・露天市集商人協會的商人','龍詩圖騰 ×1');
   if(/^Augmented Radiant.s /.test(en)&&g.il===600)return find('poetics','狩獵／詩學','舊薩雷安／拉札漢・狩獵兌換','可用狩獵任務的戰利品兌換，數量依部位');
   if(/^Asphodelos /.test(en)&&[600,605].includes(g.il))return find('oldraid','萬魔殿零式','萬魔殿邊境之獄零式','寶箱，或在拉札漢・尤爾／迷津・米雷妮兌換對應頁邊境的斷章');
   if(/^Abyssos /.test(en)&&[630,635].includes(g.il))return find('oldraid','萬魔殿零式','萬魔殿煉獄篇零式','寶箱或對應斷章');
   if(/^Ascension /.test(en)&&[660,665].includes(g.il))return find('oldraid','萬魔殿零式','萬魔殿天獄篇零式','寶箱或對應斷章');
   if(/^Light[- ]heavy /.test(en)&&g.il===710)return find('oldraid','輕量級普通','阿卡狄亞登天鬥技場輕量級','全息投影代幣兌換');
   if(/^Dark Horse Champion/.test(en)&&[730,735].includes(g.il))return find('oldraid','輕量級零式','阿卡狄亞零式登天鬥技場輕量級','寶箱或對應斷章');
   if(/^Cruiser /.test(en)&&g.il===740)return find('raid',cruiserTier()+'普通','阿卡狄亞登天鬥技場'+cruiserTier(),'全息投影代幣兌換');
   if(/^Quetzalli /.test(en)&&g.il===720)return find('tokens','神典石','九號解決方案・神典石兌換','所需代幣以現行遊戲為準');
   if(/^Augmented Quetzalli /.test(en)&&g.il===730)return find('upgrade','神典石強化','九號解決方案・神典石裝強化','原 i720 綠咬鵑裝＋相應強化材料');
   if(isOccultCrescentArmor(g))return find('field','新月島兌換','新月島裝備／強化','主屬性額外加成只在新月島生效，本頁不計入。取得方式請查看物品資料。');

   if(/^Edengate /.test(en)&&g.il===450)return find('oldraid','伊甸覺醒普通','伊甸覺醒篇普通難度','普通難度代幣兌換');
   return null;
  }
  // v1 :2096-2121
  function itemRoute(g){
   const en=g.en||g.n||'';
   if(g.simulated)return {type:'template',short:'同步示例',name:'需挑實際裝備',cost:'這格是屬性參考，不是可取得的物品。'};
   const old=knownOldRoute(g,en);if(old)return old;
   if(Object.hasOwn(recipeResultJobs,g.id))return {type:'market',short:'製作',name:g.id===26493?'金工師製作／市場板':g.market?'製作／市場板':'製作',cost:''};
   if(g.market)return {type:'market',short:'市場板',name:'市場板',cost:'Gil 依伺服器與掛單變動'};
   if(/^Augmented Historia /.test(en)&&g.il===760){
    const weapon=['武器','盾牌'].includes(g.slot),acc=['耳環','項鍊','手鐲','戒指'].includes(g.slot),mat=weapon?'疾雷強化藥':acc?'疾雷硬化藥':'疾雷強化纖維',book=acc?'第2頁次重量級斷章 ×3':'第3頁次重量級斷章 ×4';
    return {type:'upgrade',short:'神典石強化',name:'九號解決方案・瑟歐涅',cost:'原 i750 裝＋'+mat+'；可用'+book+'換材料'+(weapon?(gearJob==='PLD'?'（劍盾一起核對）':''):'，也能用狩獵、24 人團本的代幣換')};
   }
   if(g.exchange||/^(?:Historia )/.test(en)&&g.il===750){
    const cost=g.slot==='盾牌'||(g.slot==='武器'&&gearJob==='PLD')?'劍盾整組共 500 數理神典石＋通用規格神典石 v2.0':(tomeCost[g.slot]||'數理神典石；數量以遊戲內兌換為準');
    return {type:'tokens',short:'神典石',name:'九號解決方案・數理神典石兌換',cost};
   }
   if(/^Babyface Champion/.test(en)&&([765,760].includes(g.il))){
    const books={武器:'第4頁 ×8（劍盾以商店顯示為準）',盾牌:'劍盾以商店顯示為準',頭:'第2頁 ×4',身體:'第3頁 ×6',手:'第2頁 ×4',腿:'第3頁 ×6',腳:'第2頁 ×4',耳環:'第1頁 ×3',項鍊:'第1頁 ×3',手鐲:'第1頁 ×3',戒指:'第1頁 ×3'};
    return {type:'raid',short:cruiserTier()+'零式',name:cruiserTier()+'零式寶箱／希灰換裝',cost:'次重量級斷章 '+(books[g.slot]||'依部位')};
   }
   if(/^Edengrace /.test(en))return {type:'oldraid',short:'伊甸覺醒零式',name:'伊甸覺醒篇零式寶箱／斷章換裝',cost:'各部位斷章數不同；查對應物品'};
   if(/^Augmented Deepshadow /.test(en))return {type:'poetics',short:'詩學',name:'舊神典石裝備・詩學兌換',cost:'詩學數量依部位，請看物品的取得資訊'};
   if(/^Blade.s /.test(en)&&g.custom)return {type:'relic',short:'義武任務',name:'博茲雅・義軍武器最終階段',cost:'依目前任務進度；要完成義武任務和素材收集'};
   if(/manderv/i.test(en)&&g.custom)return {type:'relic',short:'曼武任務',name:'曼德維爾武器任務',cost:'依已完成的階段；請核對任務素材'};
   if(/^Phantom /.test(en))return {type:'relic',short:'幻影武器',name:'新月島・幻影武器任務',cost:'首把走任務；後續武器的強化道具可用天道神典石兌換'};
   if(/^Ageless /.test(en)&&g.il===755)return {type:'extreme',short:'極永恆黑暗',name:'極永恆黑暗殲滅戰 掉落／圖騰兌換',cost:'圖騰數量依武器部位'};
   // Armor and accessories of the field zones (Eureka, Bozja; Occult Crescent is in knownOldRoute): farmed for a long
   // time on a map of their own, so as hard as savage (field: level 5). Their weapons are relic stages (光武).
   // Eureka Anemos gear without a shared prefix (game ids in blocks): Eureka Artifact Armor <Set> / +1 / +2 (i335-345,
   // Protean Crystal at Gerolt) and the weapon stages <Name>, +1, +2, Anemos (i335-355), Pagos, Pagos +1 (i360-365), and the last stages <Name> Eureka / Physeos (i405).
   // https://ffxiv.consolegameswiki.com/wiki/Eurekan_Armor  https://ffxiv.consolegameswiki.com/wiki/Galatyn_Pagos
   {const id=Number(g.id);
    if(!['武器','盾牌'].includes(g.slot)&&id>=22006&&id<=22230)return {type:'field',short:'優雷卡',name:'禁地優雷卡・裝備兌換／強化',cost:'要在優雷卡長時間收集素材；元素加成只在優雷卡生效，本頁不計入'};
    if(['武器','盾牌'].includes(g.slot)&&(id>=21942&&id<=22005||id>=22925&&id<=22956||/ (?:Eureka|Physeos)$/.test(en)))return {type:'relic',short:'優雷卡武器',name:'禁地優雷卡・武器任務',cost:'依武器階段；要在優雷卡收集素材'};}
   if(!['武器','盾牌'].includes(g.slot)&&/^(Anemos|Elemental) /.test(en))return {type:'field',short:'優雷卡',name:'禁地優雷卡・裝備兌換／強化',cost:'要在優雷卡長時間收集素材；元素加成只在優雷卡生效，本頁不計入'};
   if(!['武器','盾牌'].includes(g.slot)&&/^(?:Augmented )?(?:Bozjan|Law's Order|Blade's) /.test(en))return {type:'field',short:'博茲雅',name:'博茲雅南方戰線・天佑女王・裝備兌換',cost:'要在博茲雅或天佑女王長時間收集素材'};
   if(['武器','盾牌'].includes(g.slot)&&/^(?:Antiquated|Anemos|Elemental|Pyros|Hydatos|Physeos|Eureka) /.test(en))return {type:'relic',short:'優雷卡武器',name:'禁地優雷卡・武器任務',cost:'依武器階段；要在優雷卡收集素材'};
   if(['武器','盾牌'].includes(g.slot)&&/^(?:Honorbound|Lawman|Law's Order|Augmented Law's Order|Resistance|Augmented Resistance|Recollection) /.test(en))return {type:'relic',short:'義武任務',name:'博茲雅・義軍武器（未完成階段）',cost:'依目前任務進度'};
   if(['武器','盾牌'].includes(g.slot)&&/^(?:Amazing )?Manderville /.test(en))return {type:'relic',short:'曼武任務',name:'曼德維爾武器任務（未完成階段）',cost:'依已完成的階段；請核對任務素材'};
   const range=oldRangeRoute(g.id);if(range)return range;
   return {type:'unknown',short:'來源待核對',name:'取得方式待核對',cost:''};
  }
  // v1 :2132-2145
  function requiresThisClear(g,duty=dutyKey){
    if(!g||!['武器','盾牌'].includes(g.slot))return false;
    const id=Number(g.id),en=g.en||'';
    const range=(a,b)=>id>=a&&id<=b;
    switch(duty){
     case 'ucob':return range(20959,20974)||g.il===345&&/^Ultimate Dreadwyrm /i.test(en);
     case 'uwu':return range(22868,22883)||g.il===375&&/\bUltima$/i.test(en);
     case 'tea':return range(28289,28306)||g.il===475&&/^Ultimate /i.test(en);
     case 'dsr':return range(36943,36962)||g.il===605&&/^Ultimate /i.test(en);
     case 'top':return range(39164,39183)||id===43642||id===43663||g.il===635&&/^Ultimate Omega/i.test(en);
     case 'fru':return isFruReward(g)||g.il===735&&/^Ultimate Edenmorn /i.test(en);
     default:return false;
    }
   }
  // v1 :2146-2148
  function savageFinalWeapon(g){
   return dutyKey==='cruiser'&&!!g&&['武器','盾牌'].includes(g.slot)&&/^Babyface Champion/i.test(g.en||'');
  }
  // v1 :2149
  function blockedAsUpgrade(g){return requiresThisClear(g)||savageFinalWeapon(g);}
  // C.find by id, through an index (the first item with that id, like find). Reference pieces are looked up for every
  // slot of every route state. Added after the v1 port.
  let catalogById=null;
  function catalogItem(id){
   if(!catalogById){catalogById=new Map();for(const v of C)if(!catalogById.has(v.id))catalogById.set(v.id,v);}
   return catalogById.get(id);
  }
  // v1 :2196-2205
  function presetPiece(k,entry){
   if(!entry)return null;
   if(entry.generic)return {g:null,melds:[],values:entry.generic};
   let g=catalogItem(entry.id);if(!g)return null;
   if(entry.relic){
    const rule=relicRules(g),input=rule?.mode==='order'?Object.keys(entry.relic).sort((a,b)=>entry.relic[b]-entry.relic[a]):entry.relic;
    const cfg=relicConfig(g,input);if(!cfg)return null;g=withRelic(g,cfg);
   }
   const melds=entry.melds||[];return {g,melds,values:assess(g,melds).synced};
  }
  // v1 :2192-2195
  function sourcePiece(k){
   if(goalMode==='shared'){const row=playerReference()?.plan.pieces[k];return row?{g:row.gear,melds:row.melds,values:assess(row.gear,row.melds).synced}:null;}
   return presetPiece(k,getPresets()[gearJob]?.[selectedPreset()]?.slots[k]);
  }
  // v1 :2206-2213
  function slotReference(k){
   if(goalMode==='sync'){
    const [d,c,w]=caps[gearKind(k)];return {name:'通用同步範例（非 BiS）',values:{d,c,t:c,...(w?{w}:{})}};
   }
   const source=sourcePiece(k),v=source?.values;
   return v?{name:goalMode==='shared'?playerReference()?.record.n:presetTitle(selectedPreset()),values:v,gear:source?.g,melds:source?.melds||[]}:null;
  }
  // v1 :1534-1547
  function selectedGoal(){
   if(goalMode==='shared'&&playerReference())return {values:playerReference().values,note:'玩家分享：'+playerReference().record.n+'。'};
   const first=dutyKey==='tea'&&['PLD','DNC'].includes(gearJob)?teaGoals[gearJob==='PLD'?'pldTrue':'dncRelic']:{values:{},note:'這套參考尚無同步數值'};
   if(goalMode==='sync'){
    const values=Object.fromEntries(Object.keys(teaGoals.sync.values).map(k=>[k,0]));
    for(const k of slotOrder)for(const [key,n] of Object.entries(slotReference(k).values))values[key]=(values[key]||0)+n;
    return {...teaGoals.sync,values};
   }
   const i=selectedPreset(),preset=getPresets()[gearJob]?.[i];
   if(!preset||(dutyKey==='tea'&&i===0&&['PLD','DNC'].includes(gearJob)))return first;
   const values={};for(const k of slotOrder){const v=sourcePiece(k)?.values;if(!v)return ['PLD','DNC'].includes(gearJob)?first:{values:{},note:'這套參考資料未齊'};for(const key of Object.keys(v))values[key]=(values[key]||0)+v[key];}
   return {values,note:presetTitle(i)+'。以此套裝在本副本的屬性為參考。'};
  }
  // v1 :2217-2227
  function candidateStones(g,i){
   const key=gearJob+':'+g.id+':'+i;
   if(meldCandidateCache.has(key))return meldCandidateCache.get(key);
   const ids=new Map();
   for(const [id,z] of Object.entries(stones)){
    if(!canMeld(g,i,+id))continue;
    const stat=z[0],k=stat==='s'?stat+z[1]:stat,old=ids.get(k);
    if(!old||z[1]>stones[old][1])ids.set(k,+id);
   }
   const values=[...ids.values()];meldCandidateCache.set(key,values);return values;
  }
  // v1 :2279
  function replacementTargetGcd(reference=selectedGoal().values){return gcdOverride?Number(gcdOverride):teaGcd(reference);}
  // v1 :2280-2289
  function trackedSavageTarget(k){
   if(dutyKey!=='cruiser'||goalMode==='sync'||goalMode==='shared')return null;
   let ref=sourcePiece(k);
   if(k==='左戒'||k==='右戒'){
    const left=sourcePiece('左戒'),right=sourcePiece('右戒'),l=slotGear('左戒'),r=slotGear('右戒');
    const score=(q,g)=>!q?.g||!g?0:q.g.id===g.id?3:alongSavageRoute(q,g)?2:0;
    if(score(right,l)+score(left,r)>score(left,l)+score(right,r))ref=k==='左戒'?right:left;
   }
   return ref?.g?.id>0?ref:null;
  }
  // v1 :2290-2295
  function alongSavageRoute(target,gear){
   if(!target?.g||!gear)return true;
   if(target.g.id===gear.id)return true;
   if(itemRoute(target.g).type!=='upgrade'||itemRoute(gear).type!=='tokens')return false;
   return target.g.il===gear.il+10&&target.g.en?.startsWith('Augmented ')&&target.g.en.slice(10)===gear.en;
  }
  // v1 :2888
  function slotGear(k){return plan.pieces[k]?.gear}
  // v1 :2889-2893
  function uniqueRingConflict(k,g,pieces=plan.pieces){
   if(!g||!meldData[g.id]?.[2]||(k!=='左戒'&&k!=='右戒'))return null;
   const other=k==='左戒'?'右戒':'左戒';
   return pieces[other]?.gear?.id===g.id?other:null;
  }
  // v1 :2748-2751
  // Crit / direct hit chance from a synced panel value, using the duty's sync level.
  // Results are in tenths of a percent (259 -> 25.9%).
  function subStatRates(panel,l=roundedLevel()){
   const f=Math.floor,c=f(200*((panel.c??l.sub)-l.sub)/l.div);
   return {crit:50+c,critDamage:1400+c,dh:f(550*((panel.h??l.sub)-l.sub)/l.div)};
  }
  // v1 :2757
  function statBase(k,l=roundedLevel()){return k==='c'||k==='h'||k==='s'||k==='n'?l.sub:k==='t'||k==='p'?l.main:0}
  // v1 :2782-2785
  // "−n ＋n" next to my panel values: points of gear stat to lose / gain before the effect moves one step.
  // One step = one ‰ of crit rate, direct hit rate, determination or tenacity bonus; for speed, 0.01 s of GCD.
  // The search really recomputes each candidate (food included, with its cap), so no formula is inverted.
  function statTierValue(k,panel,l=roundedLevel()){
   const f=Math.floor;
   return k==='c'?f(200*(panel-l.sub)/l.div):k==='h'?f(550*(panel-l.sub)/l.div):k==='t'?f(140*(panel-l.main)/l.div):k==='n'?f(112*(panel-l.sub)/l.div):k==='s'?f(130*(panel-l.sub)/l.div):null;
  }
  // v1 :2786-2795
  function statTierSteps(k,bonus,{l=roundedLevel(),food=()=>0,gcdAt=null,limit=800}={}){
   if(!['c','h','t','s','n'].includes(k))return null;
   const base=statBase(k,l),speed=k==='s'&&gcdAt;
   const tier=v=>speed?-Math.round(gcdAt(v)*100):statTierValue(k,base+v+food(v),l);
   const now=tier(bonus);let up=null,down=null;
   for(let d=1;d<=limit;d++)if(tier(bonus+d)>now){up=d;break}
   if(bonus+food(bonus)>0)for(let d=1;d<=Math.min(limit,bonus);d++)if(tier(bonus-d)<now){down=d;break}
   const at=v=>speed?gcdAt(v):base+v+food(v);
   return {k,up,down,now:at(bonus),upAt:up&&at(bonus+up),downAt:down&&at(bonus-down)};
  }
  // v1 :2760-2763
  function statRateText(k,panel,l=roundedLevel()){
   const r=subStatRates({[k]:panel},l);
   return k==='c'?ratePct(r.crit)+'｜'+ratePct(r.critDamage):k==='h'?ratePct(r.dh):'';
  }
  // v1 :2796-2802
  function statTierText(t,l=roundedLevel()){
   if(!t||!t.up&&!t.down)return '';
   const name=labels[t.k],r=p=>subStatRates({[t.k]:p},l);
   const say=p=>t.k==='c'?'暴擊率 '+ratePct(r(p).crit)+'（暴擊傷害 '+ratePct(r(p).critDamage)+'）':t.k==='h'?'直擊率 '+ratePct(r(p).dh):t.k==='t'?'信念加成 +'+(statTierValue('t',p,l)/10).toFixed(1)+'%':t.k==='n'?'堅韌加成 +'+(statTierValue('n',p,l)/10).toFixed(1)+'%':'';
   if(t.k==='s')return (t.up?'再加 '+fmt(t.up)+' 點'+name+'，GCD 再快 0.01 秒，變 '+t.upAt.toFixed(2)+' 秒':'')+(t.up&&t.down?'；':'')+(t.down?'少 '+fmt(t.down)+' 點會慢到 '+t.downAt.toFixed(2)+' 秒':'')+'。';
   return (t.up?'再加 '+fmt(t.up)+' 點'+name+'，'+say(t.upAt).replace(/^(\S+) /,'$1升到 '):'')+(t.up&&t.down?'；':'')+(t.down?'少 '+fmt(t.down)+' 點會降到 '+say(t.downAt).replace(/^\S+ /,''):'')+'。';
  }
  // v1 :2988-2998
  function gearTotals(pieces=plan.pieces){
   const before={},after={};let n=0,afterN=0;
   for(const k of slotOrder){
    const g=pieces[k]?.gear;if(!g)continue;n++;
    const melds=pieces[k]?.melds||[];
    if(!g.simulated&&(!g.custom||relicKnown(g)))for(const [key,v] of Object.entries(meldedValues(g,melds)))before[key]=(before[key]||0)+v;
    const r=assess(g,melds);
    if(r.synced){afterN++;for(const [key,v] of Object.entries(r.synced))after[key]=(after[key]||0)+v;}
   }
   return {before,after,n,afterN};
  }
  // v1 :2999
  function relicKnown(g){return !!(g?.custom&&g.relicConfig)}
  // v1 :3000
  function relicAttrs(){return tankJob(gearJob)?['c','t','s','n','h']:['c','t','h','s']}
  // v1 :3001-3009
  function relicRules(g){
   if(!g?.custom)return null;
   const part=gearJob!=='PLD'?0:g.slot==='盾牌'?2:1;
   const presets={645:[293,209,84],665:[306,219,88]};
   const caps={515:[201,144,57],535:[210,150,60]};
   if(presets[g.il]&&/manderv/i.test(g.en||''))return {mode:'order',large:presets[g.il][part],small:[72,51,21][part]};
   if(caps[g.il])return {mode:'points',max:caps[g.il][part],total:g.il===535?[468,334,134][part]:[462,330,132][part]};
   return null;
  }
  // v1 :3010-3021
  function relicConfig(g,input){
   const r=relicRules(g),keys=relicAttrs();if(!r)return null;
   if(r.mode==='order'){
    if(!Array.isArray(input)||input.length!==3||new Set(input).size!==3||input.some(k=>!keys.includes(k)))return null;
    return {order:input,stats:Object.fromEntries(input.map((k,i)=>[k,i<2?r.large:r.small]))};
   }
   const values=Object.fromEntries(keys.map(k=>[k,Number(input[k]||0)]));
   if(Object.values(values).some(v=>!Number.isInteger(v)||v<0||v>r.max))return null;
   const sum=Object.values(values).reduce((a,b)=>a+b,0);
   if(sum>r.total||sum===0)return null;
   return {stats:values};
  }
  // v1 :3022-3024
  function withRelic(g,config){
   return {...g,relicConfig:config,v:{d:g.v.d,...(g.v.w?{w:g.v.w}:{}),...config.stats}};
  }
  // v1 :3033-3130
  function optimizeRelic(active,draft=null,{onlyActive=false,allowNearest=false,coarse=1,targetGcd=null}={}){
   const keys=relicAttrs(),dmgKeys=keys.filter(k=>k!=='s'),participants=[];
   for(const k of gearJob==='PLD'?['武器','盾牌']:['武器']){
    const g=slotGear(k),rules=relicRules(g);
    if(rules&&(!onlyActive||k===active))participants.push({k,g,rules,cap:caps[g.slot][1]});
   }
   if(!participants.some(p=>p.k===active))return {error:'這件光武的配點規則尚未核對。'};
   const eligible=new Map(participants.map(p=>[p.k,p])),base={},now={};let missing=0,oldKnown=true;
   const add=(b,v)=>{for(const [k,n] of Object.entries(v||{}))b[k]=(b[k]||0)+n};
   for(const k of slotOrder){
    const p=eligible.get(k),row=plan.pieces[k],gear=row&&draft&&k===active?withRelic(row.gear,draft):row?.gear,r=gear&&assess(gear,row.melds).synced;
    if(p){
     const fixed=assess(withRelic(p.g,{stats:{}})).synced;
     add(base,fixed);if(r)add(now,r);else oldKnown=false;
    }else if(r){add(base,r);add(now,r);}
    else{
     const v=slotReference(k)?.values;
     if(!v)return {error:'還有部位缺少同步資料，先補上裝備再算。'};
     add(base,v);add(now,v);missing++;
    }
   }
   const refGoal=selectedGoal().values;
   const target=targetGcd??(gcdOverride?Number(gcdOverride):setMetrics(refGoal).gcd);
   // GCD/score go through setMetrics (page meal, cap included), same as every other recommendation.
   // meets() and orderChoices() depend only on their argument, and walk() asks again for every combination: each
   // answer is computed once (added after the v1 port).
   const meetsMemo=new Map();
   const meets=n=>{let r=meetsMemo.get(n);if(r===undefined){r=Math.round(100*setMetrics({s:n}).gcd)===Math.round(100*target);meetsMemo.set(n,r);}return r;};
   const flexible=participants.filter(p=>p.rules.mode==='points'),fixedParts=participants.filter(p=>p.rules.mode==='order');
   const cA=flexible[0]?Math.min(flexible[0].cap,flexible[0].rules.max):0,cB=flexible[1]?Math.min(flexible[1].cap,flexible[1].rules.max):0;
   const bA=flexible[0]?.rules.total||0,bB=flexible[1]?.rules.total||0,per=cA+cB,limit=bA+bB;
   const choiceMemo=new Map(),orderChoices=p=>{if(!choiceMemo.has(p))choiceMemo.set(p,orderChoicesOf(p));return choiceMemo.get(p);};
   const orderChoicesOf=p=>keys.flatMap(a=>keys.filter(b=>b!==a).flatMap(b=>keys.filter(c=>c!==a&&c!==b).map(c=>{
    const cfg=relicConfig(p.g,[a,b,c]);
    return {k:p.k,cfg,v:Object.fromEntries(keys.map(k=>[k,Math.min(p.cap,cfg.stats[k]||0)]))};
   })));
   let best=null;
   // GCD only depends on skill speed, so it is computed once per speed total; a candidate that is already out on its
   // GCD gap skips the damage formula (same choices as computing both every time; added after the v1 port).
   const gcdBySpeed=new Map(),scoreOf=routeScorer();
   const evaluate=(v,parts,boost)=>{
    const sp=(base.s||0)+(v.s||0)+(boost.s||0);let atSpeed=gcdBySpeed.get(sp);
    if(atSpeed===undefined){const g=setMetrics({s:sp}).gcd;atSpeed={gcd:g,gap:Math.round(Math.abs(g-target)*100)};gcdBySpeed.set(sp,atSpeed);}
    const actualGcd=atSpeed.gcd,gap=atSpeed.gap;
    if((!allowNearest&&gap)||(best&&gap>best.gap))return;
    const score=scoreOf(base,v,boost);
    if(!score||(best&&gap===best.gap&&score<best.score-1e-12))return;
    const total={...base};add(total,v);add(total,boost);
    // At equal score prefer fewer skill-speed points, then the current known allocation.
    const dist=oldKnown?keys.reduce((sum,k)=>sum+Math.abs((total[k]||0)-(now[k]||0)),0):0;
    if(best&&gap===best.gap&&Math.abs(score-best.score)<1e-12&&((total.s||0)>(best.total.s||0)||((total.s||0)===(best.total.s||0)&&dist>=best.dist)))return;
    best={score,dist,total,parts,gap,actualGcd,boost:{...boost}};
   };
   const solve=(fixed,parts)=>{
    const speed=(base.s||0)+(fixed.s||0);
    if(!flexible.length){if(allowNearest||meets(speed))evaluate(fixed,parts,{});return;}
    let want=-1,closest=Infinity;
    for(let n=0;n<=per;n++){
     if(meets(speed+n)){want=n;break;}
     if(allowNearest){const gap=Math.round(Math.abs(teaGcd({s:speed+n})-target)*100);if(gap<closest){closest=gap;want=n;}}
    }
    if(want<0)return;
    // Only the minimum extra speed in the target tier is needed by this model.
    // A+B allocation is feasible if both items can cover their required minimum
    // and the combined points are within budget.
    const x=dmgKeys[0],y=dmgKeys[1],z=dmgKeys[2];
    // The hill-climb rescans points the grid or an earlier climb step already scored; scoring one again never changes
    // the best, so it is skipped. One boost object is reused (evaluate copies it when it keeps it). Added after the
    // v1 port.
    const climbed=new Set(),boost={s:want};boost[x]=0;boost[y]=0;boost[z]=0;
    const scan=(i0,i1,j0,j1,step)=>{
     const climb=step===1&&coarse>1;
     // The want and i terms of remA/remB are the same for every j (integers, so the sums are exact either way).
     const wantA=bA-Math.max(0,want-cB),wantB=bB-Math.max(0,want-cA);
     for(let i=Math.max(0,i0);i<=Math.min(per,i1)&&want+i<=limit;i+=step){
      const iA=wantA-Math.max(0,i-cB),iB=wantB-Math.max(0,i-cA);
      for(let j=Math.max(0,j0);j<=Math.min(per,j1)&&want+i+j<=limit;j+=step){
      if(climb){
       if(i%coarse===0&&j%coarse===0)continue;
       const seenKey=i*(per+1)+j;if(climbed.has(seenKey))continue;climbed.add(seenKey);
      }
      const remA=iA-Math.max(0,j-cB);
      const remB=iB-Math.max(0,j-cA);
      if(remA<0||remB<0)continue;
      const q=Math.min(per,remA+cB,remB+cA,limit-want-i-j);
      boost[x]=i;boost[y]=j;boost[z]=q;
      evaluate(fixed,parts,boost);
      }
     }
    };
    // coarse>1 (route search only): scan a grid, then every point around the best cell. The editor keeps the full scan.
    scan(0,per,0,per,coarse);
    // Hill-climb from the best grid cell until it stops moving.
    for(let it=0,prev='';coarse>1&&it<10&&best?.boost?.s===want;it++){
     const bx=best.boost[x],by=best.boost[y];if(prev===bx+':'+by)break;prev=bx+':'+by;
     scan(bx-coarse,bx+coarse,by-coarse,by+coarse,1);
    }
   };
   function walk(i,fixed,parts){
    if(i===fixedParts.length){solve(fixed,parts);return;}
    for(const o of orderChoices(fixedParts[i])){const next={...fixed};add(next,o.v);walk(i+1,next,[...parts,o]);}
   }
   walk(0,{},[]);
   if(!best)return {error:'這組光武配不到 '+target.toFixed(2)+' 秒。先用整套的 GCD 建議調整其他部位。'};
   if(flexible.length){
    const t=Object.fromEntries(keys.map(k=>[k,best.boost[k]||0])),sum=keys.reduce((a,k)=>a+t[k],0);
    const rawA=Object.fromEntries(keys.map(k=>[k,Math.max(0,t[k]-cB)]));
    let want=Math.max(0,sum-bB-Object.values(rawA).reduce((a,b)=>a+b,0));
    for(const k of keys){const bump=Math.min(want,Math.min(t[k],cA)-rawA[k]);rawA[k]+=bump;want-=bump;}
    const rawB=Object.fromEntries(keys.map(k=>[k,t[k]-rawA[k]]));
    const good=flexible.map((p,i)=>{
     const raw=i?rawB:rawA,c=i?cB:cA;
     let rest=p.rules.total-Object.values(raw).reduce((a,b)=>a+b,0);
     for(const k of dmgKeys){if(raw[k]===c){const extra=Math.min(rest,p.rules.max-c);raw[k]+=extra;rest-=extra;}}
     const cfg=relicConfig(p.g,raw);
     return {k:p.k,cfg,v:Object.fromEntries(keys.map(k=>[k,Math.min(p.cap,raw[k]||0)])),left:rest};
    });
    if(good.some(x=>!x.cfg))return {error:'配點沒能通過武器的點數上限檢查。'};
    best.parts.push(...good);
   }
   best.parts.sort((a,b)=>Number(b.k==='武器')-Number(a.k==='武器'));
   const before=oldKnown?teaHitIndex(now):null;
   return {parts:best.parts,target,missing,nearest:best.gap>0,actualGcd:best.actualGcd,delta:before?100*(best.score/before-1):null,same:oldKnown&&teaGcd(now)===target};
  }
  // v1 :3391-3394
  function teaGcd(g,meal=activeCruiserMeal()){
   const {div}=roundedLevel(),speed=mealAdjusted(g,'s',meal);
   return Math.floor(Math.floor((1000-Math.floor(130*speed/div))*2.5)*(100-traitHaste())/1000)/100;
  }
  // GCD worn in town (not in the duty): raw gear and melds at the top level with no sync or slot caps, that level's
  // trait haste, and the same meal as teaGcd with its cap read at that level. Added after the v1 port (not in 76c4935).
  function townGcd(g,meal=activeCruiserMeal()){
   const top=levelData[Math.max(...Object.keys(levelData).map(Number))];
   const speed=(g.s||0)+mealDelta(g,'s',meal,gearJob,top);
   return Math.floor(Math.floor((1000-Math.floor(130*speed/top.div))*2.5)*(100-(profiles[gearJob].haste||0))/1000)/100;
  }
  // v1 :3395-3408
  function teaHitIndex(g,job=gearJob,meal=job===gearJob?activeCruiserMeal():null){
   if(meal)g={...g,...Object.fromEntries(['c','t','h','n'].map(key=>[key,mealAdjusted(g,key,meal)]))};
   const {main,div,tank:apTank,other:apOther}=roundedLevel(job),tank=tankJob(job),mod=profiles[job].mod;
   if(!g.w||!g.d)return null;
   const ap=(100+Math.trunc((tank?apTank:apOther)*(Math.floor(main*mod/100)+g.d-main)/main))/100;
   const wd=Math.floor(main*mod/1000+g.w)/100;
   const cRate=Math.min(1,Math.max(0,Math.floor(200*(g.c||0)/div+50)/1000));
   const cMult=(1400+Math.floor(200*(g.c||0)/div))/1000;
   const dRate=Math.min(1,Math.max(0,Math.floor(550*(g.h||0)/div)/1000));
   const det=(1000+Math.floor(140*(g.t||0)/div))/1000;
   const ten=tank?(1000+Math.floor(112*(g.n||0)/div))/1000:1;
   if(profiles[job].hit==='guaranteed')return ap*wd*ten*(det+Math.floor(140*(g.h||0)/div)/1000)*cMult*1.25;
   return ap*wd*det*ten*(1+cRate*(cMult-1))*(1+.25*dRate);
  }
  // v1 :3412-3422
  // Single entry for "full gear totals + meal -> GCD / damage index". Recommendations and routes should call this
  // instead of teaGcd/teaHitIndex directly, so every comparison uses the same meal (default: the page's chosen meal).
  // meal: a food object, null for no food; omitted = the active meal for the current job.
  // setMetrics(a+b+c,{only:'score'}).score for three stat objects, without building the sum (the relic search calls
  // it hundreds of thousands of times). Same meal, level and formula as teaHitIndex: each factor of its product
  // depends on one stat, so each is computed once per stat value and multiplied in the same order (bit-for-bit the
  // same number). One scorer per job and meal for the whole context. Added after the v1 port.
  const scorers=new Map();
  function routeScorer(job=gearJob,meal=activeCruiserMeal()){
   let byMeal=scorers.get(job);if(!byMeal){byMeal=new Map();scorers.set(job,byMeal);}
   if(!byMeal.has(meal))byMeal.set(meal,makeScorer(job,meal));
   return byMeal.get(meal);
  }
  function makeScorer(job,meal){
   const level=roundedLevel(job);
   const fedOf=key=>{
    const stat=meal?.stats.find(([id])=>mealStatKeys[id]===key&&(id!==45||!magicJob(job))&&(id!==46||magicJob(job)));
    const base=key==='t'||key==='p'?level.main:level.sub;
    return stat?x=>x+Math.min(stat[2],Math.floor((x+base)*stat[1]/100)):x=>x;
   };
   const memo=f=>{const m=new Map();return x=>{let r=m.get(x);if(r===undefined){r=f(x);m.set(x,r);}return r;};};
   const {main,div,tank:apTank,other:apOther}=level,tank=tankJob(job),mod=profiles[job].mod,guaranteed=profiles[job].hit==='guaranteed';
   const apK=tank?apTank:apOther,apF=Math.floor(main*mod/100),wdF=main*mod/1000;
   const fc=fedOf('c'),ft=fedOf('t'),fh=fedOf('h'),fn=fedOf('n');
   const apOf=memo(d=>(100+Math.trunc(apK*(apF+d-main)/main))/100);
   const wdOf=memo(w=>Math.floor(wdF+w)/100);
   const cMultOf=memo(c=>(1400+Math.floor(200*(fc(c)||0)/div))/1000);
   const critOf=memo(c=>{const v=fc(c)||0,cRate=Math.min(1,Math.max(0,Math.floor(200*v/div+50)/1000));return 1+cRate*(cMultOf(c)-1);});
   const dhOf=memo(h=>1+.25*Math.min(1,Math.max(0,Math.floor(550*(fh(h)||0)/div)/1000)));
   const dhAddOf=memo(h=>Math.floor(140*(fh(h)||0)/div)/1000);
   const detOf=memo(t=>(1000+Math.floor(140*(ft(t)||0)/div))/1000);
   const tenOf=memo(n=>tank?(1000+Math.floor(112*(fn(n)||0)/div))/1000:1);
   return (a,b,c)=>{
    const d=(a.d||0)+(b.d||0)+(c.d||0),w=(a.w||0)+(b.w||0)+(c.w||0);
    if(!w||!d)return null;
    const cc=(a.c||0)+(b.c||0)+(c.c||0),t=(a.t||0)+(b.t||0)+(c.t||0),h=(a.h||0)+(b.h||0)+(c.h||0),n=(a.n||0)+(b.n||0)+(c.n||0);
    if(guaranteed)return apOf(d)*wdOf(w)*tenOf(n)*(detOf(t)+dhAddOf(h))*cMultOf(cc)*1.25;
    return apOf(d)*wdOf(w)*detOf(t)*tenOf(n)*critOf(cc)*dhOf(h);
   };
  }
  function setMetrics(g,{job=gearJob,meal=job===gearJob?activeCruiserMeal():null,only=''}={}){
   if(only==='score'){
    // Same numbers as the full path, without the extra objects (the route search calls this many times).
    if(!meal)return {score:teaHitIndex(g,job,null),meal};
    const level=roundedLevel(job),f=Object.assign({},g);
    for(const key of ['c','t','h','n'])f[key]=(g[key]||0)+mealDelta(g,key,meal,job,level);
    return {score:teaHitIndex(f,job,null),meal};
   }
   const fed={...g};if(meal)for(const key of ['c','t','h','n','s','p'])fed[key]=(g[key]||0)+mealDelta(g,key,meal,job,roundedLevel(job));
   return {gcd:teaGcd(g,meal),gearGcd:teaGcd(g,null),score:teaHitIndex(g,job,meal),fed,meal};
  }
  // v1 :3434-3492
  function fitGcdOptions(k,current,{meldOnly=false,pieces=plan.pieces,skipSlots=null,noNewOvermeld=false,preserveExisting=false,freshBlueSlots=null}={}){
   const row=pieces[k],g=row?.gear,m=g&&meldData[g.id];if(skipSlots?.has(k)||!g||keptGear(row))return [];
   const base=assess(g,row?.melds).synced;if(!base)return [];
   const tracked=trackedSavageTarget(k),newBlue=!!freshBlueSlots?.has(k),ownGrad=!newBlue&&tracked?.g.id===g.id;
   const out=[],same=delta=>delta!==0;
   const add=(after,edits,swap,penalty,desc,edge=false,shop='',gear=g,melds=[])=>{
    const delta=(after.s||0)-(base.s||0);
    if(!same(delta))return;
    const total={...current};for(const key of ['d','w','c','t','h','n','s','p'])total[key]=(current[key]||0)+(after[key]||0)-(base[key]||0);
    const dmg=teaHitIndex(total)||0;
    out.push({k,delta,edits,swap,penalty,desc,edge,shop,dmg,gear,melds});
   };
   // Items synced down cannot be adjusted by materia. Turn each live socket into
   // one legal what-if at a time; overmelds use the same tier restriction as editing.
   if(m&&g.il<=dutyCap()&&m[0]&&!(row.melds||[]).slice(m[0]).some(Boolean)){
    const max=m[1]?5:m[0],prev=Array.from({length:max},(_,i)=>Number(row.melds?.[i]||0));
    const speed=Object.entries(stones).filter(([,z])=>z[0]==='s').map(([id])=>Number(id));
    let states=[{melds:prev,edits:0,penalty:0,changed:[],score:0}];
    for(let i=0;i<max;i++){
     const original=prev[i],over=i>=m[0],options=new Set([original,...(noNewOvermeld&&over?[]:speed.filter(id=>canMeld(g,i,id))),...(stones[original]?.[0]==='s'?[0]:[])]);
     if(preserveExisting&&original&&!newBlue){options.clear();options.add(original);}
     const next=new Map();
     for(const prevState of states)for(const id of options){
      const changed=id!==original,melds=[...prevState.melds];melds[i]=id;
      if(id&&over&&melds.slice(0,i).some(x=>!x))continue;
      if(noNewOvermeld&&!id&&prev.slice(Math.max(m[0],i+1)).some(Boolean))continue;
      const after=assess(g,melds).synced;
      const edits=prevState.edits+Number(changed),penalty=prevState.penalty+(changed?(over?3:0)+(id?1:0):0);
      const changes=changed?[...prevState.changed,i]:prevState.changed;
      const total={...current};for(const key of comparedGearStats)total[key]=(current[key]||0)+(after[key]||0)-(base[key]||0);
      const score=teaHitIndex(total)||0,code=(after.s||0)+':'+Number(melds.slice(0,i+1).every(Boolean));
      const old=next.get(code);
      if(!old||edits<old.edits||edits===old.edits&&(penalty<old.penalty||penalty===old.penalty&&score>old.score))next.set(code,{melds,edits,penalty,changed:changes,score});
     }
     states=[...next.values()];
    }
    for(const st of states){
     if(!st.edits||ownGrad&&!followsGraduationSockets(row.melds,st.melds,tracked))continue;
     const text=st.changed.map(i=>(i>=m[0]?'禁斷':'安全洞')+(i+1)+'：'+gcdGemName(st.melds[i])).join('、');
     add(assess(g,st.melds).synced,st.edits,0,st.penalty,k+' '+text,st.changed.some(i=>i>=m[0]),'',g,st.melds);
    }
   }
   const effort={market:0,tokens:1,poetics:1,dungeon:2,extreme:2,upgrade:3,oldraid:3,raid:4,relic:5,unknown:99};
   const ring=k==='左戒'?'右戒':k==='右戒'?'左戒':null;
   if(!meldOnly&&!ownGrad)for(const x of C){
    if(x.id===g.id||!tcAllowed(x)||x.slot!==g.slot||x.custom||!verifiedTwGear(x)||blockedAsUpgrade(x)||(ring&&meldData[x.id]?.[2]&&slotGear(ring)?.id===x.id))continue;
     if(tracked&&(!alongSavageRoute(tracked,x)||itemRoute(x).type==='upgrade'))continue;
     const sockets=tracked?.g.id===x.id?(tracked.melds||[]):[];
     const after=assess(x,sockets).synced;if(!after||!same((after.s||0)-(base.s||0)))continue;
    const route=itemRoute(x);if(route.type==='unknown')continue;
    add(after,1,1,(effort[route.type]??7),k+'：'+x.n,false,route.cost,x,sockets);
   }
   const unique=new Map();
   for(const o of out){
    const prior=unique.get(o.delta);
    if(!prior||o.swap<prior.swap||o.swap===prior.swap&&(o.penalty<prior.penalty||o.penalty===prior.penalty&&o.dmg>prior.dmg))unique.set(o.delta,o);
   }
   return [...unique.values()];
  }
  // v1 :3493-3508
  function findGcdFit(current,target,options={}){
   const now=current.s||0,aim=Math.round(target*100);
   const allowed=speed=>speed>=0&&Math.round(teaGcd({s:speed})*100)===aim;
   const rank=(a,b)=>a.swaps-b.swaps||a.edits-b.edits||a.effort-b.effort||b.power-a.power;
   let states=new Map([[0,{swaps:0,edits:0,effort:0,power:0,path:[]}]]);
   for(const k of slotOrder){
    const steps=fitGcdOptions(k,current,options),next=new Map(states);
    for(const [d,row] of states)for(const o of steps){
     const n=d+o.delta;if(n< -now)continue;
     const v={swaps:row.swaps+o.swap,edits:row.edits+o.edits,effort:row.effort+o.penalty,power:row.power+o.dmg,path:[...row.path,o]};
     if(!next.has(n)||rank(v,next.get(n))<0)next.set(n,v);
    }
    states=next;
   }
   return [...states].filter(([d])=>d&&allowed(now+d)).map(([d,row])=>({...row,speed:now+d})).sort(rank)[0]||null;
  }
  // v1 :3537
  // For the page's own swap suggestions: the ranges above stay out of them.
  function suggestLevel(g){return oldRangeRoute(g.id)?null:routeLevelOf(g)}
  // What getting it takes, in a few words (要打普通難度), for the sources whose type alone says something else (an old crafted
  // piece's upgrade needs no savage material, a 24-man raid is no savage). '' where the type says it right.
  function routeNeed(g){
   const s=itemRoute(g).short||'';
   return /普通$/.test(s)?'要打普通難度':ROUTE_NEED[s]||'';
  }
  function routeLevelOf(g){return routeLevelByType[itemRoute(g).type]??null}
  // v1 :3541
  function routeRelicSlots(pieces){return (gearJob==='PLD'?['武器','盾牌']:['武器']).filter(k=>relicRules(pieces[k]?.gear))}
  // v1 :3542
  function routeRelicBase(g){return withRelic(g,{stats:{}})}
  // v1 :3544-3571
  // Every distinct synced result of re-melding g. prev: melds on it now ([] for a new item); changes counts sockets that differ.
  function routeMeldStates(g,prev=[]){
   const m=meldData[g?.id];
   if(!m||!m[0]||g.custom||g.il>dutyCap())return [];
   const max=m[1]?5:m[0];
   const memoKey=gearJob+'|'+Array.from({length:max},(_,i)=>Number(prev[i]||0)).join(',');
   let memo=meldStateCache.get(g);if(!memo){memo=new Map();meldStateCache.set(g,memo);}
   if(!memo.has(memoKey))memo.set(memoKey,meldStatesOf(g,prev,m,max));
   return memo.get(memoKey);
  }
  function meldStatesOf(g,prev,m,max){
   // Same states in the same order as v1, keyed by (normal sockets in order, the multiset of filled advanced
   // sockets, all filled). Stones get small codes so the keys are cheap to build (added after the v1 port).
   const codes=new Map([[0,0]]),code=id=>{let c=codes.get(id);if(c===undefined){c=codes.size;codes.set(id,c);}return c;};
   const optionsAt=Array.from({length:max},(_,i)=>{
    const old=Number(prev[i]||0);
    return [...new Set([old,0,...candidateStones(g,i).filter(id=>stones[id][0]!=='p'||healerJob(gearJob))])].filter(id=>!id||id===old||canMeld(g,i,id));
   });
   // Numeric key: normal codes, then the sorted advanced codes (each at least 1), then the all-filled bit.
   const codesAt=optionsAt.map(list=>list.map(code));
   const R=codes.size+1,advSpan=R**(max-Math.min(max,m[0]));
   // Synced stats without building objects: the same sums and caps as meldInfo. A stat signature is the gain on each
   // stat over the bare item, read as one number (every gain lies between 0 and the room under that stat's cap).
   const capOf=k=>m[3][stoneStats.indexOf(k)]??0,addAt=new Map();
   const stoneAt=(i,id)=>{const key=i+':'+id;if(!addAt.has(key))addAt.set(key,canMeld(g,i,id)?[comparedGearStats.indexOf(stones[id][0]),stones[id][1],capOf(stones[id][0])]:null);return addAt.get(key);};
   const plain=routeVector(g.v),mult=[];let span=1;
   for(const [x,k] of comparedGearStats.entries()){mult[x]=span;span*=Math.max(0,(stoneStats.includes(k)?capOf(k):0)-plain[x])+1;}
   const direct=!g.error&&!g.simulated,numeric=direct&&span<2**52;
   const grow=(st,i,id)=>{
    const a=stoneAt(i,id);if(!a)return st;
    const add=Math.min(a[1],Math.max(0,a[2]-st.vec[a[0]]));if(!add)return st;
    const vec=[...st.vec];vec[a[0]]+=add;return {vec,sig:st.sig+add*mult[a[0]]};
   };
   // When the key fixes the number of changes (no materia now in the advanced sockets), every candidate under one key
   // has the same stats and changes, so the last socket can go straight to one entry per stat signature: the first
   // candidate with that signature, replaced by the first one with fewer changes. That is what keying the last
   // socket and then reducing by signature gives, without the tens of thousands of keys of a five-socket item.
   const fastLast=numeric&&optionsAt.every((_,i)=>i<m[0]||!Number(prev[i]||0));
   // Numeric signatures: key every layer by (stat signature, all filled so far) instead of by the stones chosen. What a
   // socket can add depends only on the stats so far (each stat's cap) and on whether the sockets before it are filled,
   // and a capped sum does not depend on the order, so each (signature, filled) needs only its fewest changes: the same
   // results (signature → fewest changes) with far fewer states (17^4 orderings of a five-socket item collapse to the
   // few hundred sums they reach). (near-bis-speed)
   if(numeric){
    // A state is its last stone and the state before it (the materia list is read back only for the results), and a
    // transition allocates only when it is kept. Among ways to one (signature, filled), keep the fewest changes, then the
    // fewest stones (no stone that adds nothing, no overmeld that one stone in a normal socket covers), then the first in
    // socket order with each socket's options in order (the stone on it now, empty, then the candidates): what is there
    // now stays in the earliest sockets. What a socket can add depends only on (signature, filled), so the best prefix
    // to a state is a prefix of the best result through it. rank orders the states of a layer as their materia lists.
    let cur=[{up:null,id:0,len:0,changes:0,stones:0,full:true,vec:plain,sig:0,rank:0}];
    for(let i=0;i<max;i++){
     const old=Number(prev[i]||0),options=optionsAt[i],normal=i<m[0],next=new Map(),n=options.length;
     // Per option: the stat it adds to (-1: none), its points and that stat's cap, read once per socket.
     const at=new Int32Array(n),pts=new Float64Array(n),cap=new Float64Array(n),step=new Float64Array(n);
     for(let oi=0;oi<n;oi++){const a=options[oi]?stoneAt(i,options[oi]):null;at[oi]=a?a[0]:-1;if(a){pts[oi]=a[1];cap[oi]=a[2];step[oi]=mult[a[0]];}}
     for(const st of cur)for(let oi=0;oi<n;oi++){
      const id=options[oi];
      if(id&&!normal&&!st.full)continue;
      const x=at[oi],add=x<0?0:Math.min(pts[oi],Math.max(0,cap[oi]-st.vec[x]));
      const changes=st.changes+(id!==old?1:0),stones=st.stones+(id?1:0),full=st.full&&!!id,sig=add?st.sig+add*step[oi]:st.sig,key=sig*2+(full?1:0);
      const ord=st.rank*n+oi,prior=next.get(key);
      if(prior&&(changes>prior.changes||changes===prior.changes&&(stones>prior.stones||stones===prior.stones&&ord>prior.ord)))continue;
      let vec=st.vec;if(add){vec=vec.slice();vec[x]+=add;}
      next.set(key,{up:st,id,len:i+1,changes,stones,full,vec,sig,ord,rank:0});
     }
     // Insertion order is kept for the results' order; the ranks follow the materia lists.
     cur=[...next.values()];
     const byOrd=[...cur].sort((a,b)=>a.ord-b.ord);for(let r=0;r<byOrd.length;r++)byOrd[r].rank=r;
    }
    // Synced stats of a result: the bare item's plus what the materia added (meldedValues, the same sums and caps as
    // the signature), checked against assess for the bare item so a mismatch falls back to assess.
    const base=assess(g,[]).synced,baseVec=routeVector(base),fast=baseVec.every((v,x)=>v===plain[x]);
    const out=new Map();
    for(const st of cur){
     const prior=out.get(st.sig);if(prior&&(st.changes>prior.changes||st.changes===prior.changes&&(st.stones>prior.stones||st.stones===prior.stones&&st.rank>prior.rank)))continue;
     const melds=new Array(st.len);for(let s=st;s.up;s=s.up)melds[s.len-1]=s.id;
     while(melds.length&&!melds.at(-1))melds.pop();
     let stats;
     // Keys in meldInfo's order: the item's own, then each stat as its first stone is met.
     if(fast){stats={...base};for(let i=0;i<melds.length;i++){const a=melds[i]?stoneAt(i,melds[i]):null;if(a)stats[comparedGearStats[a[0]]]=st.vec[a[0]];}}
     else stats=assess(g,melds).synced;
     if(stats)out.set(st.sig,{melds,changes:st.changes,stats,stones:st.stones,rank:st.rank});
    }
    return [...out.values()].map(({melds,changes,stats})=>({melds,changes,stats}));
   }
   let states=new Map([[0,{melds:[],changes:0,nk:0,adv:[],an:0,full:true,vec:plain,sig:0}]]);
   for(let i=0;i<max;i++){
    const old=Number(prev[i]||0),options=optionsAt[i],optCodes=codesAt[i];
    const normal=i<m[0];
    if(fastLast&&i===max-1){
     const out=new Map();
     for(const st of states.values())for(let oi=0;oi<options.length;oi++){
      const id=options[oi];
      if(id&&!normal&&!st.full)continue;
      const changes=st.changes+Number(id!==old),sig=grow(st,i,id).sig,prior=out.get(sig);
      if(prior&&changes>=prior.changes)continue;
      const melds=[...st.melds,id];while(melds.length&&!melds.at(-1))melds.pop();
      const stats=assess(g,melds).synced;if(stats)out.set(sig,{melds,changes,stats});
     }
     return [...out.values()];
    }
    const next=new Map();
    for(const st of states.values())for(let oi=0;oi<options.length;oi++){
     const id=options[oi];
     if(id&&!normal&&!st.full)continue;
     const c=optCodes[oi],changes=st.changes+Number(id!==old),full=st.full&&!!id;
     let nk=st.nk,an=st.an,at=-1;
     if(normal)nk=nk*R+c;
     else if(id){
      // Insert c into the sorted codes and re-read them as a number.
      const adv=st.adv;at=adv.length;while(at>0&&adv[at-1]>c)at--;an=0;
      for(let x=0;x<=adv.length;x++)an=an*R+(x<at?adv[x]:x===at?c:adv[x-1]);
     }
     const key=((nk*advSpan)+an)*2+Number(full);
     const prior=next.get(key);
     if(!prior||changes<prior.changes){
      let adv=st.adv;if(at>=0){adv=[...adv];adv.splice(at,0,c);}
      const grown=numeric?grow(st,i,id):st;
      next.set(key,{melds:[...st.melds,id],changes,nk,adv,an,full,vec:grown.vec,sig:grown.sig});
     }
    }
    states=next;
   }
   const out=new Map();
   for(const st of states.values()){
    const melds=[...st.melds];while(melds.length&&!melds.at(-1))melds.pop();
    if(!numeric){
     // assess() does not add materia here (error / example gear), or the signature would not fit: v1's path as is.
     const stats=assess(g,melds).synced;if(!stats)continue;
     const sig=routeVector(stats).join(','),prior=out.get(sig);
     if(!prior||st.changes<prior.changes)out.set(sig,{melds,changes:st.changes,stats});
     continue;
    }
    const prior=out.get(st.sig);
    if(!prior||st.changes<prior.changes){const stats=assess(g,melds).synced;if(stats)out.set(st.sig,{melds,changes:st.changes,stats});}
   }
   return [...out.values()];
  }
  // v1 :3572-3580
  function routeStoneText(gear,before=[],after=[]){
   const added=new Map();let removed=0;
   for(let i=0;i<Math.max(before.length,after.length);i++){
    const a=Number(before[i]||0),b=Number(after[i]||0);if(a===b)continue;
    if(b){const name=labels[stones[b][0]]+'石';added.set(name,(added.get(name)||0)+1);}else removed++;
   }
   const parts=[...added].map(([name,n])=>n+' 顆'+name);
   return (parts.length?'換 '+parts.join('＋'):'')+(removed?(parts.length?'，':'')+'拆 '+removed+' 顆':'');
  }
  // v1 :3582-3620
  // Candidate states for one slot. Level 0 keep, 1 for materia / relic re-allocation, otherwise the item's source.
  // base: set totals the slot sits in (to pre-screen under-cap gear); speedDir: +1 / -1 when the target needs more / less
  // speed than now, 0 when the speed is right. Under-cap gear with speed materia is only listed toward that direction.
  // sourceOk: the caller's own rule on where a piece may come from (route's optionFilter, 下一步). It is asked before the
  // best few are kept, and then every source the page knows counts, not only those of the page's own suggestions.
  function routeSlotOptions(k,row,{levelOk,excluded,flexRelic,noSwap,base=null,speedDir=0,sourceOk=null}){
   const g=row?.gear;if(!g)return [];
   const relic=flexRelic&&relicRules(g),baseGear=relic?routeRelicBase(g):g;
   const keepStats=assess(baseGear,row.melds||[]).synced;if(!keepStats)return [];
   const out=[{k,kind:'keep',gear:baseGear,melds:row.melds||[],vec:routeVector(keepStats),changes:0,level:0,relic:!!relic}];
   if(keptGear(row))return out;
   if(!excluded.has('meld:'+k)&&levelOk(1))for(const st of routeMeldStates(g,row.melds||[])){
    if(!st.changes)continue;
    out.push({k,kind:'meld',gear:baseGear,melds:st.melds,vec:routeVector(baseGear===g?st.stats:assess(baseGear,st.melds).synced),changes:st.changes,level:1,relic:!!relic,key:'meld:'+k});
   }
   if(noSwap||(trackedSavageTarget(k)?.g.id===g.id))return out;
   const orig=assess(g,row.melds||[]).synced,ring=k==='左戒'?'右戒':k==='右戒'?'左戒':null,seen=new Map();
   const capped=Number.isFinite(dutyCap());
   const pool=capped?C:[...new Set([...(gearOptionsBySlot[k]||[]).slice(0,8).map(o=>o.g),slotReference(k)?.gear,trackedSavageTarget(k)?.g].filter(Boolean))];
   const pace=new Map(),same=new Map(),baseSeen=new Map(),baseScore=base?setMetrics(base,{only:'score'}).score||0:0;
   for(const x of pool){
    if(x.id===g.id||!tcAllowed(x)||x.slot!==gearKind(k)||!verifiedTwGear(x)||requiresThisClear(x)||blockedAsUpgrade(x))continue;
    if(!capped&&x.il<g.il)continue;
    // Cheap checks first: under-cap gear with less main stat is skipped before its source and materia are looked up.
    if(capped&&!relicRules(x)&&!x.custom){
     const p0=assess(x).synced;if(!p0||(p0.w||0)<(orig.w||0))continue;
     if((p0.d||0)<(orig.d||0)&&!(base&&x.il<=dutyCap()&&meldData[x.id]?.[0]&&(p0.d||0)>=(orig.d||0)*ROUTE_MELD_MAIN&&(speedDir||routeMeldCeiling(x,p0,base,orig)>baseScore*(1+ROUTE_TIE))))continue;
    }
    if(sourceOk&&!sourceOk({k,kind:'swap',gear:x}))continue;
    const level=sourceOk?routeLevelOf(x):suggestLevel(x);if(level===null||!levelOk(level)||excluded.has('swap:'+k+':'+x.id))continue;
    if(relicRules(x)&&(excluded.has('relic')||!flexRelic))continue;
    if(x.custom&&!relicRules(x))continue;
    const gear=relicRules(x)?routeRelicBase(x):x;
    const canMeldHere=gear.il<=dutyCap()&&!gear.custom&&meldData[gear.id]?.[0];
    const plain=assess(gear).synced;if(!plain||(plain.w||0)<(orig.w||0))continue;
    // Lower main stat than now: only under-cap gear that can take materia, and only with a base to check it against.
    const lowMain=(plain.d||0)<(orig.d||0);
    if(lowMain&&!(capped&&canMeldHere&&base&&(plain.d||0)>=(orig.d||0)*ROUTE_MELD_MAIN))continue;
    const bsig=routeVector(plain).join(',')+'|'+(canMeldHere?meldData[gear.id].slice(0,3).join(','):'')+'|'+(slotReference(k)?.gear?.id===x.id?x.id:'');
    const seenBase=baseSeen.get(bsig);if(seenBase!==undefined&&seenBase<=level)continue;baseSeen.set(bsig,level);
    const ref=slotReference(k),refMelds=ref?.gear?.id===x.id?(ref.melds||[]):[];
    const variants=canMeldHere?routeMeldStates(gear,[]).map(s=>({melds:s.melds,stones:s.melds.filter(Boolean).length,stats:s.stats})):[{melds:refMelds,stones:refMelds.filter(Boolean).length}];
    for(const v of variants){
     // A fill from routeMeldStates carries its synced stats (assess of the same gear and materia).
     const stats=v.stats||assess(gear,v.melds).synced;if(!stats||(stats.w||0)<(orig.w||0)||(stats.d||0)<(orig.d||0)*(lowMain?ROUTE_MELD_MAIN:1))continue;
     if(lowMain){
      // Same speed as now: must already beat the current piece on its own. A speed change is kept only when it comes
      // from speed materia, toward the target, and per item only the smallest step with the best score (below), so
      // the search does not blow up. (Gear whose own speed differs pushed better older routes out of the beam.)
      const ds=(stats.s||0)-(orig.s||0);
      if(ds){
       if(Math.sign(ds)!==speedDir||(stats.s||0)===(plain.s||0))continue;
       const sc=routeSwapScore(base,orig,stats),cur=pace.get(x.id);
       if(!cur||Math.abs(ds)<cur.ds||Math.abs(ds)===cur.ds&&sc>cur.sc)pace.set(x.id,{ds:Math.abs(ds),sc,stats,v,level,gear});
       continue;
      }
      const sc=routeSwapScore(base,orig,stats);if(!(sc>baseScore*(1+ROUTE_TIE)))continue;
      // Per item keep the best materia fill at this speed only.
      const cur=same.get(x.id);if(!cur||sc>cur.sc)same.set(x.id,{sc,stats,v,level,gear,ds:0});
      continue;
     }
     const vec=routeVector(stats),sig=vec.join(',');
     const o={k,kind:'swap',gear,melds:v.melds,vec,changes:1+v.stones,level,relic:!!relicRules(x),key:'swap:'+k+':'+x.id,ring:ring&&meldData[x.id]?.[2]?x.id:0};
     const prior=seen.get(sig);
     if(!prior||level<prior.level||level===prior.level&&o.changes<prior.changes)seen.set(sig,o);
    }
   }
   // Best few overall plus best few from easy sources, so the easy-only pass can reuse this list (routeBundleGen).
   const top=(m,n)=>{const all=[...m].sort((a,b)=>b[1].sc-a[1].sc);return [...new Set([...all.slice(0,n),...all.filter(e=>e[1].level<4).slice(0,n)])]};
   // Speed changes widen the search most, so fewer of them.
   for(const [id,{stats,v,level,gear}] of [...top(same,ROUTE_MELD_KEEP),...top(pace,1)]){
    const vec=routeVector(stats),sig=vec.join(','),prior=seen.get(sig);
    const o={k,kind:'swap',gear,melds:v.melds,vec,changes:1+v.stones,level,relic:false,key:'swap:'+k+':'+id,ring:ring&&meldData[id]?.[2]?id:0};
    if(!prior||level<prior.level||level===prior.level&&o.changes<prior.changes)seen.set(sig,o);
   }
   out.push(...seen.values());
   return out;
  }
  // Upper bound for under-cap gear: every socket's points added to every damage sub stat at once (never reachable,
  // so a piece that cannot beat the current one even then is safely skipped).
  function routeMeldCeiling(x,plain,base,orig){
   const m=meldData[x.id],n=m[1]?5:m[0],up={...plain},most=Math.max(...Object.values(stones).filter(z=>z[0]!=='s').map(z=>z[1]));
   for(const key of ['c','t','h','n','p'])if(key!=='n'||tankJob(gearJob))if(key!=='p'||healerJob(gearJob))up[key]=(up[key]||0)+n*most;
   return routeSwapScore(base,orig,up);
  }
  // Easier alternatives for one slot of a complete set: items from an easier source (lower routeLevelOf), each with
  // the materia that scores best while the in-duty GCD stays where it is. Synced duties cap gear above the item
  // level cap (its materia then counts for nothing); everything else counts its materia in full. Only losses of at
  // most maxLoss are kept, and nothing that beats the current piece (that is an improvement, not an alternative).
  // Sorted easiest first, then by smallest loss.
  function easierAlternatives(k,{pieces=plan.pieces,maxLoss=ALT_MAX_LOSS,limit=ALT_PER_SLOT}={}){
   const row=pieces[k],g=row?.gear;
   if(!g||keptGear(row)||g.simulated)return [];
   const own=suggestLevel(g);if(own===null||own<=1)return [];
   const z=gearTotals(pieces);if(z.afterN!==slotOrder.length||slotOrder.some(s=>pieces[s]?.gear?.simulated))return [];
   const orig=assess(g,row.melds||[]).synced;if(!orig)return [];
   const base=z.after,start=setMetrics(base);if(!start.score)return [];
   const floor=start.score*(1-maxLoss),gcd=Math.round(start.gcd*100),kind=gearKind(k);
   const best=new Map();
   for(const x of C){
    if(x.id===g.id||x.slot!==kind||!tcAllowed(x)||x.custom||relicRules(x)||!verifiedTwGear(x)||requiresThisClear(x)||blockedAsUpgrade(x))continue;
    if(uniqueRingConflict(k,x,pieces))continue;
    const level=suggestLevel(x);if(level===null||level>=own)continue;
    const plain=assess(x).synced;if(!plain)continue;
    // Normal sockets only: overmelding (禁斷) costs materia and is not "easier".
    const sockets=x.il<=dutyCap()?meldData[x.id]?.[0]||0:0;
    if(routeSwapScore(base,orig,altCeiling(x,plain,sockets))<floor)continue;
    const fills=altFills(x,sockets);
    for(const melds of fills){
     const stats=assess(x,melds).synced;if(!stats)continue;
     const t={...base};for(const key of comparedGearStats)t[key]=(t[key]||0)-(orig[key]||0)+(stats[key]||0);
     const m=setMetrics(t);if(Math.round(m.gcd*100)!==gcd||!(m.score>=floor))continue;
     const stones=melds.filter(Boolean).length,prior=best.get(x.id);
     if(!prior||m.score>prior.score+1e-9||Math.abs(m.score-prior.score)<=1e-9&&stones<prior.stones)best.set(x.id,{g:x,melds:[...melds],stones,level,score:m.score,sync:stats,gcd:m.gcd});
    }
   }
   return [...best.values()].map(o=>({g:o.g,melds:o.melds,level:o.level,sync:o.sync,prior:orig,gcdBefore:start.gcd,gcdAfter:o.gcd,
     gain:100*(o.score/start.score-1),route:itemRoute(o.g)}))
    .filter(o=>o.gain<=ROUTE_TIE*100)
    .sort((a,b)=>a.level-b.level||b.gain-a.gain||a.g.id-b.g.id)
    // Two items with the same synced stats and difficulty are one choice: keep the first.
    .filter((o,i,list)=>list.findIndex(p=>p.level===o.level&&routeVector(p.sync).join()===routeVector(o.sync).join())===i).slice(0,limit);
  }
  // Recommended pieces for one slot of a complete set (the picker's 推薦 list, v1's 推薦 tab): items that keep the
  // in-duty GCD and raise single-hit damage, each with the normal-socket materia that scores best. Overmelding is left
  // out (it costs materia the player may not have). The worn piece is not listed. Best gain first, at most `limit`.
  // 補上推薦魔晶石 (v1 fillRecommendedMelds :1504, for a whole set given as pieces): fill the empty sockets that count,
  // one at a time in slot order, each with the stone that keeps the GCD nearest target and then hits hardest.
  //  target: the GCD to keep or reach (null: this set's own GCD, so speed is never added);
  //  ref: {slot: melds} to prefer for the same piece (the other side's); includeOver: overmeld sockets too.
  // Sockets of pieces above the duty's item level do not count after sync and are left empty. Pieces not changed.
  function emptyMeldSockets(row,includeOver=false){
   const g=row?.gear,m=g&&meldData[g.id];
   if(!m?.[0]||g.custom||g.simulated||g.il>dutyCap()||keptGear(row))return [];
   return Array.from({length:includeOver&&m[1]?5:m[0]},(_,i)=>i).filter(i=>!Number(row.melds?.[i]));
  }
  function fillMelds(pieces,{includeOver=false,target=null,meal=activeCruiserMeal(),ref={}}={}){
   const next={...pieces},totals={...gearTotals(pieces).after},changes=[];
   const goal=target??teaGcd(totals,meal),gap=v=>Math.abs(Math.round(v*100)-Math.round(goal*100));
   for(const k of slotOrder){
    const row=next[k],g=row?.gear,free=emptyMeldSockets(row,includeOver);if(!free.length)continue;
    const config=meldData[g.id],melds=[...(row.melds||[])].map(Number),prefer=(ref[k]||[]).map(Number);
    for(const i of free){
     if(i>=config[0]&&Array.from({length:i},(_,j)=>melds[j]).some(id=>!id))break;  // overmeld only after every earlier socket
     const before=assess(g,melds).synced,now=teaGcd(totals,meal),baseGap=gap(now),speedCanHelp=now>goal;
     const options=[...new Set([...candidateStones(g,i),...(prefer[i]&&canMeld(g,i,prefer[i])?[prefer[i]]:[])])].flatMap(id=>{
      const trial=[...melds];trial[i]=id;
      const after=assess(g,trial).synced,stat=stones[id][0],effect=(after[stat]||0)-(before[stat]||0);
      // Piety and tenacity only where the other side has them: the score counts tenacity for a tank, but at the point
      // steps it can look better one socket at a time than it is for the whole set (no built-in tank set melds it).
      if(effect<=0||(stat==='s'&&!speedCanHelp)||(stat==='p'||stat==='n')&&id!==prefer[i])return [];
      const changed={...totals,[stat]:(totals[stat]||0)+effect},gcd=teaGcd(changed,meal);
      if(gap(gcd)>baseGap||stat==='s'&&gcd<goal)return [];
      return [{id,changed,dist:gap(gcd),score:teaHitIndex(changed,gearJob,meal)||0,road:stat==='s'?effect:0,preferred:id===prefer[i],cap:stones[id][1]-effect,effect}];
     });
     // Slower than the target: speed first (one stone seldom moves the GCD a step, so the step alone cannot tell).
     options.sort((a,b)=>a.dist-b.dist||(speedCanHelp?b.road-a.road:0)||Number(b.preferred)-Number(a.preferred)||b.score-a.score||b.road-a.road||b.effect-a.effect||a.cap-b.cap||a.id-b.id);
     const pick=options[0];if(!pick)continue;
     while(melds.length<i)melds.push(0);melds[i]=pick.id;
     Object.assign(totals,pick.changed);changes.push({k,i,id:pick.id});
    }
    next[k]={...row,melds};
   }
   // One socket at a time misses what only adds up (the greedy pass can pile up a stat whose steps fall badly): try every
   // other stone in each filled socket and keep a change that hits harder without moving the GCD further from the target.
   const scoreOf=t=>teaHitIndex(t,gearJob,meal)||0,sum=()=>{const t={...gearTotals(next).after};return t};
   for(let pass=0;pass<4;pass++){
    let better=false;
    for(const ch of changes){
     const row=next[ch.k],g=row.gear,base=sum(),baseGap=gap(teaGcd(base,meal)),baseScore=scoreOf(base);
     let best=null;
     for(const id of candidateStones(g,ch.i)){
      if(id===ch.id||['p','n'].includes(stones[id][0]))continue;
      const ms=[...row.melds];ms[ch.i]=id;
      const t={...gearTotals({...next,[ch.k]:{...row,melds:ms}}).after},gc=teaGcd(t,meal),sc=scoreOf(t);
      if(gap(gc)>baseGap||(stones[id][0]==='s'&&gc<goal&&teaGcd(base,meal)>=goal))continue;
      if(sc>baseScore+1e-9&&(!best||sc>best.sc))best={id,ms,sc};
     }
     if(best){next[ch.k]={...row,melds:best.ms};ch.id=best.id;better=true}
    }
    if(!better)break;
   }
   return {pieces:next,changes};
  }
  // 魔晶石備料 (v1 supplySockets :1236): every socket of the set that counts, with its success chance p
  // (1 safe; overmeld at the HQ rates for craftable pieces and grade V or up; null: no known rate).
  function supplySockets(pieces=plan.pieces){
   return slotOrder.flatMap(k=>{
    const row=pieces[k],g=row?.gear,m=meldData[g?.id];
    if(!m||g.il>dutyCap())return [];
    return (row.melds||[]).flatMap((id,i)=>{
     id=Number(id);if(!id||!canMeld(g,i,id))return [];
     const over=i>=m[0],z=stones[id],p=over?(g.market&&z[2]>=5?[.17,.10,.07,.05][i-m[0]]:null):1;
     return [{k,i,id,over,p}];
    });
   });
  }
  function slotPicks(k,{pieces=plan.pieces,limit=8}={}){
   const row=pieces[k],g=row?.gear;
   if(!g||g.simulated)return [];
   const z=gearTotals(pieces);if(z.afterN!==slotOrder.length||slotOrder.some(s=>pieces[s]?.gear?.simulated))return [];
   const orig=assess(g,row.melds||[]).synced;if(!orig)return [];
   const base=z.after,start=setMetrics(base);if(!start.score)return [];
   const floor=start.score*(1+ROUTE_TIE),gcd=Math.round(start.gcd*100),kind=gearKind(k),best=new Map();
   for(const x of C){
    if(x.id===g.id||x.slot!==kind||!tcAllowed(x)||x.custom||relicRules(x)||!verifiedTwGear(x)||blockedAsUpgrade(x))continue;
    if(uniqueRingConflict(k,x,pieces))continue;
    const plain=assess(x).synced;if(!plain)continue;
    const sockets=x.il<=dutyCap()?meldData[x.id]?.[0]||0:0;
    if(routeSwapScore(base,orig,altCeiling(x,plain,sockets))<floor)continue;
    for(const melds of altFills(x,sockets)){
     const stats=assess(x,melds).synced;if(!stats)continue;
     const t={...base};for(const key of comparedGearStats)t[key]=(t[key]||0)-(orig[key]||0)+(stats[key]||0);
     const m=setMetrics(t);if(Math.round(m.gcd*100)!==gcd||!(m.score>=floor))continue;
     const stones=melds.filter(Boolean).length,prior=best.get(x.id);
     if(!prior||m.score>prior.score+1e-9||Math.abs(m.score-prior.score)<=1e-9&&stones<prior.stones)best.set(x.id,{g:x,melds:[...melds],stones,score:m.score,sync:stats});
    }
   }
   return [...best.values()].map(o=>({g:o.g,melds:o.melds,sync:o.sync,gain:100*(o.score/start.score-1),gcd:start.gcd,route:itemRoute(o.g),level:routeLevelOf(o.g)}))
    .sort((a,b)=>b.gain-a.gain||(a.level??9)-(b.level??9)||a.g.id-b.g.id)
    // Same synced stats = the same choice for the numbers: keep the easier (then the first) one.
    .filter((o,i,list)=>list.findIndex(p=>routeVector(p.sync).join()===routeVector(o.sync).join())===i).slice(0,limit);
  }
  // Upper bound with every normal socket's points on every damage sub stat at once.
  function altCeiling(x,plain,sockets){
   if(!sockets)return plain;
   const up={...plain},most=Math.max(0,...Array.from({length:sockets},(_,i)=>candidateStones(x,i)).flat().filter(id=>stones[id][0]!=='s').map(id=>stones[id][1]));
   for(const key of ['c','t','h','n','p'])if(key!=='n'||tankJob(gearJob))if(key!=='p'||healerJob(gearJob))up[key]=(up[key]||0)+sockets*most;
   return up;
  }
  // Every fill of the normal sockets, one per resulting stat set (an empty socket included).
  function altFills(x,sockets){
   let fills=[[]];
   for(let i=0;i<sockets;i++){
    const ids=[0,...candidateStones(x,i).filter(id=>stones[id][0]!=='p'||healerJob(gearJob))],seen=new Map();
    for(const f of fills)for(const id of ids){const melds=[...f,id],key=routeVector(assess(x,melds).synced).join(',');if(!seen.has(key))seen.set(key,melds);}
    fills=[...seen.values()];
   }
   return fills.map(f=>f.some(Boolean)?f:[]);
  }
  // Score of the set after taking `from` out of `base` and putting `to` in.
  function routeSwapScore(base,from,to){
   const t={...base};for(const key of comparedGearStats)t[key]=(t[key]||0)-(from[key]||0)+(to[key]||0);
   return routeScorer()(t,NO_STATS,NO_STATS)||0;
  }
  // v1 :3621-3625
  function routeSpeedRange(target){
   const aim=Math.round(target*100);let lo=null,hi=null;
   for(let s=0;s<=6000;s++){if(Math.round(setMetrics({s}).gcd*100)===aim){if(lo===null)lo=s;hi=s;}else if(lo!==null)break;}
   return lo===null?null:[lo,hi];
  }
  // v1 :3626-3629
  function routeWithPieces(pieces,fn){
   const saved=plan.pieces;plan.pieces=pieces;
   try{return fn()}finally{plan.pieces=saved}
  }
  // v1 :3630-3652
  function routeSteps(from,to){
   const steps=[];
   for(const k of slotOrder){
    const a=from[k],b=to[k];if(!a?.gear||!b?.gear)continue;
    const swap=a.gear.id!==b.gear.id,relicChanged=!swap&&relicRules(b.gear)&&JSON.stringify(a.gear.relicConfig||null)!==JSON.stringify(b.gear.relicConfig||null);
    const meldChanged=!swap&&personalCountMelds(a.melds,b.melds)>0;
    if(!swap&&!relicChanged&&!meldChanged)continue;
    const level=swap?routeLevelOf(b.gear):1;
    const relic=!!relicRules(b.gear);
    const route=swap?itemRoute(b.gear):null;
    let title,detail;
    if(swap){title=k+'・換裝 '+b.gear.n;detail=route.short+(b.melds.some(Boolean)?'，'+routeStoneText(b.gear,[],b.melds):'');}
    else if(relicChanged){
     const s0=a.gear.relicConfig?.stats?.s||0,s1=b.gear.relicConfig?.stats?.s||0;
     title=k+'・改光武配點';detail='現有'+(itemRoute(b.gear).short||'光武')+(s0!==s1?'，'+labels.s+' '+s0+'→'+s1:'');
     if(meldChanged)detail+='；'+routeStoneText(b.gear,a.melds,b.melds);
    }else{title=k+'・'+routeStoneText(b.gear,a.melds,b.melds);detail='魔晶石・市場';}
    steps.push({k,title,detail,level,relic,swap,meldsBefore:swap?[]:[...(a.melds||[])],relicText:relicChanged&&!swap?detail:'',key:swap?'swap:'+k+':'+b.gear.id:relic?'relic':'meld:'+k,
     edit:{k,gear:b.gear,melds:[...(b.melds||[])],desc:title,shop:swap?route.name:''}});
   }
   const order=s=>s.relic?0:s.swap?2+s.level:1;
   return steps.sort((x,y)=>order(x)-order(y)||slotOrder.indexOf(x.k)-slotOrder.indexOf(y.k));
  }
  // v1 :3654-3821
  // One full search under a source rule. Returns {reached, pieces, steps, metrics} or a closest result with why.
  function* routeSearch({target=replacementTargetGcd(),levelOk=()=>true,noSwap=false,excluded=routeExcluded(),pieces=plan.pieces,nearest=true,optionCache=new Map(),optionFilter=null,sourceOk=null,again=ROUTE_AGAIN}={}){
   const actual=gearTotals(pieces);
   if(actual.afterN!==slotOrder.length||slotOrder.some(k=>pieces[k]?.gear?.simulated))return {error:'先補齊整套裝備，再配速度。'};
   const range=routeSpeedRange(target);if(!range)return {error:'這個目標速度算不出來。'};
   const start=setMetrics(actual.after);
   const flexSlots=(gearJob==='PLD'?['武器','盾牌']:['武器']).filter(k=>!keptGear(pieces[k])&&!(excluded.has('relic')&&relicRules(pieces[k]?.gear)));
   const startCs=Math.round(start.gcd*100),speedDir=startCs>Math.round(target*100)?1:startCs<Math.round(target*100)?-1:0;
   // The nearest-target retries below search the same pieces again; their slot options only differ by speed direction.
   if(!optionCache.has(speedDir))optionCache.set(speedDir,slotOrder.map(k=>routeSlotOptions(k,pieces[k],{levelOk,excluded,flexRelic:flexSlots.includes(k),noSwap,base:actual.after,speedDir,sourceOk})));
   // A cached list was built with every source and swap allowed; the easy-only and materia-only passes filter it.
   const options=optionFilter?optionCache.get(speedDir).map(list=>list.filter(optionFilter)):optionCache.get(speedDir);
   if(options.some(o=>!o.length))return {error:'有部位讀不到同步後屬性。'};
   const si=comparedGearStats.indexOf('s');
   // Upper bound only (any relic the slot could hold); build() checks the real allocation. A slot with no relic among
   // its options cannot add relic speed, so it adds nothing here (otherwise every state "needs" a relic that never comes).
   const relicMax=flexSlots.filter(k=>options[slotOrder.indexOf(k)].some(o=>o.relic)).reduce((n,k)=>n+(caps[pieces[k].gear.slot]?.[1]||0),0),relicSpeeds=Array.from({length:relicMax+1},(_,i)=>i);
   // Remaining-speed bounds for pruning (relic speed comes on top of the base allocation).
   const minS=options.map(list=>Math.min(...list.map(o=>o.vec[si]))),maxS=options.map(list=>Math.max(...list.map(o=>o.vec[si])));
   const sufMin=[],sufMax=[];let a=0,b=0;
   for(let i=options.length-1;i>=0;i--){sufMin[i]=a;sufMax[i]=b;a+=minS[i];b+=maxS[i];}
   const lo=range[0]-relicMax,hi=range[1];
   // Out of reach even with every option: say where it stops, then route to the nearest GCD that works.
   const fastS=b+relicMax,slowS=a;
   if(range[0]>fastS||range[1]<slowS){
    const fastest=setMetrics({s:fastS}).gcd,slowest=setMetrics({s:slowS}).gcd;
    const stuck=slotOrder.filter((k,i)=>minS[i]===maxS[i]&&!flexSlots.includes(k));
    let closest=null;
    if(nearest){
     const edge=Math.round((range[0]>fastS?fastest:slowest)*100),dir=Math.sign(Math.round(start.gcd*100)-edge);
     for(let g=edge;dir&&g!==Math.round(start.gcd*100);g+=dir){
      const r=yield* routeSearch({target:g/100,levelOk,noSwap,excluded,pieces,nearest:false,optionCache,optionFilter,sourceOk});
      if(r.reached){closest=r;break;}
     }
    }
    return {reached:false,start,target,fastest,slowest,stuck,closest};
   }
   // Per slot: keep, for each speed delta, the best few by local score plus the one with fewest changes.
   const zero=comparedGearStats.map(()=>0);
   // Ranking during the search: a flexible relic is searched with no points, so score states as if it kept its
   // current non-speed points. The exact allocation is chosen at the end by optimizeRelic.
   const offset=zero.map((_,i)=>i===si?0:flexSlots.reduce((n,k)=>n+(relicRules(pieces[k]?.gear)?(pieces[k].gear.relicConfig?.stats?.[comparedGearStats[i]]||0):0),0));
   {
    // Baseline closer to the end state: the relic will likely pay the speed still missing with today's gear,
    // so shrink its damage points by that much before measuring each option's gain.
    const keepSpeed=options.reduce((n,list)=>n+list[0].vec[si],0),dmg=offset.reduce((a,b)=>a+b,0);
    const need=Math.max(0,Math.min(relicMax,range[0]-keepSpeed));
    if(dmg>0)for(let i=0;i<offset.length;i++)offset[i]=Math.round(offset[i]*Math.max(0,dmg-need)/dmg);
    offset[si]=need;
   }
   const meal=activeCruiserMeal(),nk=comparedGearStats.length;
   // routeScorer gives the same number as setMetrics(v,{meal,only:'score'}).score with its factors memoized per stat
   // value (the search scores tens of thousands of states). Added after the v1 port.
   const scoreOf=routeScorer(gearJob,meal);
   const rank=vec=>{const v={};for(let i=0;i<nk;i++)v[comparedGearStats[i]]=vec[i]+offset[i];return scoreOf(v,NO_STATS,NO_STATS)||0;};
   const keepVec=options.reduce((v,list)=>routeAddVec(v,list[0].vec),zero),keepScore=rank(keepVec);
   const pruned=options.map(list=>{
    const groups=new Map();
    for(const o of list){
     const local=routeAddVec(keepVec,o.vec.map((x,i)=>x-list[0].vec[i]));
     o.local=rank(local);
     // log gain vs keeping this slot: the estimate is a product of per-stat factors, so gains add up well enough to rank
     o.gain=o.local>0&&keepScore>0?Math.log(o.local/keepScore):-Infinity;
     // Kind and level stay apart: the relic is re-allocated at the end, so the search score can misjudge them.
     const key=o.vec[si]+':'+o.kind+':'+o.level;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);
    }
    const keep=[];
    for(const g of groups.values()){
     const byScore=[...g].sort((x,y)=>y.local-x.local||x.changes-y.changes);
     const fewest=[...g].sort((x,y)=>x.changes-y.changes||y.local-x.local)[0];
     keep.push(...new Set([...byScore.slice(0,ROUTE_OPT),fewest]));
    }
    return keep;
   });
   // A points relic can add any amount of speed, so nearby speed totals share a beam bucket; otherwise keys are exact.
   const bucket=flexSlots.some(k=>relicRules(pieces[k]?.gear)?.mode==='points')?4:1;
   let states=[{vec:zero,path:[],changes:0,steps:0,level:0,ring:0,score:0}];
   for(const [i,list] of pruned.entries()){
    // Per key keep only what the beam keeps: the best ROUTE_BEAM by score (ties: fewer steps, fewer changes, earlier
    // first) plus the one with the fewest steps / changes. Same result as collecting every candidate and sorting, but
    // a candidate is only built when it makes the cut.
    const next=new Map();let spMin=Infinity,spMax=-Infinity;
    const better=(a,b)=>a.score>b.score||a.score===b.score&&(a.steps<b.steps||a.steps===b.steps&&a.changes<b.changes);
    const fewer=(a,b)=>a.steps<b.steps||a.steps===b.steps&&(a.changes<b.changes||a.changes===b.changes&&a.score>b.score);
    let order=0;
    // The option fields the loop reads, as plain numbers (same values; the loop runs states x options, often a
    // million times per search, and the option objects come in several shapes). Added after the v1 port.
    const nOpt=list.length,oSp=new Float64Array(nOpt),oStep=new Uint8Array(nOpt),oChg=new Float64Array(nOpt),oGain=new Float64Array(nOpt),oRing=new Float64Array(nOpt);
    for(let j=0;j<nOpt;j++){const o=list[j];oSp[j]=o.vec[si];oStep[j]=o.kind!=='keep'?1:0;oChg[j]=o.changes;oGain[j]=o.gain;oRing[j]=o.ring||0;}
    const minLeft=sufMin[i],maxLeft=sufMax[i];
    for(const st of states){
     const stSp=st.vec[si],stSteps=st.steps,stChg=st.changes,stScore=st.score,stRing=st.ring;
     for(let j=0;j<nOpt;j++){
     if(oRing[j]&&stRing===oRing[j])continue;
     const sp=stSp+oSp[j];
     if(sp+minLeft>hi||sp+maxLeft<lo)continue;
     const steps=stSteps+oStep[j],changes=stChg+oChg[j],score=stScore+oGain[j],n=order++;
     if(sp<spMin)spMin=sp;if(sp>spMax)spMax=sp;
     // Speed bucket and step count (0-3) as one number: the same keys as 'bucket:steps', cheaper to build.
     const key=Math.floor(sp/bucket)*4+(steps<3?steps:3);
     let slot=next.get(key);if(!slot){slot={top:[],few:null};next.set(key,slot);}
     // better() and fewer() against the slot's last top entry and its fewest entry, on the plain numbers.
     const last=slot.top.length<ROUTE_BEAM?null:slot.top[slot.top.length-1],few=slot.few;
     const inTop=!last||score>last.score||score===last.score&&(steps<last.steps||steps===last.steps&&changes<last.changes);
     const isFew=!few||steps<few.steps||steps===few.steps&&(changes<few.changes||changes===few.changes&&score>few.score);
     if(!inTop&&!isFew)continue;
     const o=list[j];
     const t={vec:routeAddVec(st.vec,o.vec),path:o.kind==='keep'?st.path:[...st.path,o],changes,steps,level:st.level+o.level,ring:st.ring||o.ring,score,n};
     if(inTop){let at=slot.top.length;while(at>0&&better(t,slot.top[at-1]))at--;slot.top.splice(at,0,t);if(slot.top.length>ROUTE_BEAM)slot.top.pop();}
     if(isFew)slot.few=t;
     }
    }
    // Too many keys: nearby speed totals share a key (see ROUTE_KEYS). Kept candidates are enough, since the best few
    // of a merged group are among the best few of its parts.
    let groups=next;
    if(next.size>ROUTE_KEYS){
     const w=Math.ceil((spMax-spMin+1)/(bucket*ROUTE_KEYS/4))*bucket;
     groups=new Map();
     // Same order as before: key by key, and within a key in the order the candidates came.
     for(const slot of next.values())for(const t of [...new Set([...slot.top,slot.few])].sort((a,b)=>a.n-b.n)){
      const key=Math.floor(t.vec[si]/w)*4+Math.min(t.steps,3);let g=groups.get(key);if(!g){g={top:[],few:null};groups.set(key,g);}
      g.all=(g.all||[]);g.all.push(t);
     }
     for(const g of groups.values()){
      for(const t of g.all){
       let at=g.top.length;while(at>0&&better(t,g.top[at-1]))at--;if(at<ROUTE_BEAM){g.top.splice(at,0,t);if(g.top.length>ROUTE_BEAM)g.top.pop();}
       if(!g.few||fewer(t,g.few))g.few=t;
      }
     }
    }
    states=[];
    for(const g of groups.values())states.push(...new Set([...g.top,g.few]));
    yield;
   }
   const ready=states.filter(st=>relicSpeeds.some(r=>st.vec[si]+r>=range[0]&&st.vec[si]+r<=range[1]));
   // Comparable estimate across speed totals: give a points relic the speed this state still needs, and spread the
   // rest greedily (8 points at a time) over the damage stats. optimizeRelic then does the exact allocation for the leaders.
   const rankRaw=vec=>{const v={};for(let i=0;i<nk;i++)v[comparedGearStats[i]]=vec[i];return scoreOf(v,NO_STATS,NO_STATS)||0;};
   const dmgIdx=relicAttrs().filter(k=>k!=='s').map(k=>comparedGearStats.indexOf(k));
   const relicEstimate=st=>{
    let total=0,max=0;
    for(const k of flexSlots){
     const g=st.path.find(p=>p.k===k)?.gear||pieces[k].gear,r=relicRules(g);if(!r)continue;
     if(r.mode!=='points')return rank(st.vec);
     total+=r.total;max+=Math.min(caps[g.slot]?.[1]||0,r.max);
    }
    if(!total)return rankRaw(st.vec);
    const want=Math.max(0,range[0]-st.vec[si]);if(want>max)return 0;
    const add=zero.slice();add[si]=want;let rem=total-want;
    while(rem>0){
     let best=-1,bi=-1;
     for(const i of dmgIdx){if(add[i]>=max)continue;const n=Math.min(8,rem,max-add[i]);add[i]+=n;const sc=rankRaw(routeAddVec(st.vec,add));add[i]-=n;if(sc>best){best=sc;bi=i;}}
     if(bi<0)break;const n=Math.min(8,rem,max-add[bi]);add[bi]+=n;rem-=n;
    }
    return rankRaw(routeAddVec(st.vec,add));
   };
   for(const st of ready)st.score=relicEstimate(st);
   // States with different speed totals need different relic speed, so their search scores are not comparable:
   // allocate the relic exactly for the best state of each speed total, plus the fewest-change ones.
   const bySpeed=new Map();for(const st of ready){const k=st.vec[si];if(!bySpeed.has(k))bySpeed.set(k,[]);bySpeed.get(k).push(st);}
   const finals=[...new Set([...[...ready].sort((x,y)=>y.score-x.score).slice(0,ROUTE_FINAL*4),...[...bySpeed.values()].flatMap(list=>list.sort((x,y)=>y.score-x.score).slice(0,1)),...[...ready].sort((x,y)=>x.steps-y.steps||x.changes-y.changes||y.score-x.score).slice(0,12)])];
   const results=[];
   const build=(st,allowNearest=false,coarse=6)=>{
    const next={...pieces};
    for(const o of st.path)next[o.k]={gear:o.gear,choice:'',melds:[...o.melds]};
    const relicNow=flexSlots.filter(k=>relicRules(next[k].gear));
    for(const k of relicNow)if(next[k].gear===pieces[k].gear)next[k]={...next[k],gear:routeRelicBase(pieces[k].gear)};
    const l=next['左戒']?.gear,r=next['右戒']?.gear;if(l?.id&&l.id===r?.id&&meldData[l.id]?.[2])return null;
    if(relicNow.length){
     const memoKey=[target,coarse,allowNearest,relicNow.map(k=>next[k].gear.id).join('+'),st.vec.join(',')].join('|');
     let res=routeRelicMemo.get(memoKey);
     if(!res){res=routeWithPieces(next,()=>optimizeRelic(relicNow[0],null,{allowNearest,coarse,targetGcd:target}));routeRelicMemo.set(memoKey,res);}
     if(res.error)return null;
     for(const p of res.parts||[])next[p.k]={...next[p.k],gear:withRelic(next[p.k].gear,p.cfg)};
    }
    const metrics=setMetrics(gearTotals(next).after);
    return {pieces:next,metrics};
   };
   const aim=Math.round(target*100);
   let built=0;
   for(const st of finals){
    if(++built%3===0)yield;
    const r=build(st);if(!r||Math.round(r.metrics.gcd*100)!==aim||!r.metrics.score)continue;
    const steps=routeSteps(pieces,r.pieces);
    results.push({...r,st,steps,changes:st.changes,maxLevel:Math.max(0,...steps.map(s=>s.level))});
   }
   if(results.length){
    if(Math.round(start.gcd*100)===aim&&start.score)results.push({pieces,metrics:start,steps:[],changes:0,maxLevel:0});
    // The leaders get the full relic scan (the search used a coarse grid).
    if(flexSlots.length)for(const r of [...results].sort((x,y)=>y.metrics.score-x.metrics.score).slice(0,6)){
     yield;
     if(!r.st)continue;
     const exact=build(r.st,false,2);
     if(exact&&Math.round(exact.metrics.gcd*100)===aim&&exact.metrics.score>r.metrics.score){r.pieces=exact.pieces;r.metrics=exact.metrics;r.steps=routeSteps(pieces,exact.pieces);}
    }
    let picked=routeTidy(routePick(results),{pieces,options,flexSlots,range});
    // One more search from the tidied result (off, see ROUTE_AGAIN).
    if(again&&picked.steps.length){
     const more=yield* routeSearch({target,levelOk,noSwap,excluded,pieces:picked.pieces,nearest:false,optionFilter,sourceOk,again:false});
     if(more.reached&&more.steps?.length&&more.metrics.score>picked.metrics.score*(1+ROUTE_TIE)){
      const steps=routeSteps(pieces,more.pieces);
      picked={...picked,pieces:more.pieces,metrics:more.metrics,steps,maxLevel:Math.max(0,...steps.map(s=>s.level))};
     }
    }
    return finishRoute({...picked,reached:true,start,target,pieces0:pieces});
   }
   if(!nearest)return {reached:false,start,target};
   // Closest reachable GCD, then the best score there.
   // One entry per state: the relic speed that lands closest to the target band.
   const reach=states.map(st=>({st,s:Math.min(Math.max(st.vec[si],range[0]),st.vec[si]+relicMax)}));
   let fast=-Infinity,slow=Infinity;for(const st of states){fast=Math.max(fast,st.vec[si]+relicMax);slow=Math.min(slow,st.vec[si]);}
   const gap=x=>Math.abs(Math.round(setMetrics({s:x.s}).gcd*100)-aim);
   for(const x of reach)x.gap=gap(x);
   let close=null;
   for(const x of reach.sort((p,q)=>p.gap-q.gap||q.st.score-p.st.score).slice(0,30)){
    yield;
    const r=build(x.st,true);if(!r)continue;
    const gap=Math.abs(Math.round(r.metrics.gcd*100)-aim);
    if(!close||gap<close.gap||gap===close.gap&&r.metrics.score>close.metrics.score)close={...r,gap};
   }
   const stuck=slotOrder.filter((k,i)=>minS[i]===maxS[i]&&!flexSlots.includes(k));
   const closeGcd=close&&close.metrics.gcd;
   return {reached:false,start,target,fastest:setMetrics({s:fast}).gcd,slowest:setMetrics({s:slow}).gcd,stuck,
    closest:close&&close.gap<Math.abs(Math.round(start.gcd*100)-aim)?finishRoute({...close,steps:routeSteps(pieces,close.pieces),reached:true,start,target:closeGcd,pieces0:pieces}):null};
  }
  // Tidy the picked route (added after the v1 port). The beam ranks each slot's options on their own and adds the
  // gains as an estimate, so it can end on a mix that only just reaches the speed (a +1 speed stone) or misses a
  // better one; re-running the route on the result then still found steps. Two passes on the result:
  // 1. with every option of every slot (the full lists, not the beam's pruned ones), move one slot, or two slots
  //    that hand speed to each other, while the GCD stays on the target and the score rises; repeat until nothing does;
  // 2. put each step back as it was when the target still holds and the score stays within ROUTE_TIE of pass 1.
  // Relic slots stay as the search allocated them.
  function routeTidy(pick,{pieces,options,flexSlots,range}){
   if(!pick?.steps?.length&&!pick?.pieces)return pick;
   const si=comparedGearStats.indexOf('s'),nk=comparedGearStats.length;
   // Kept slots (choice keep/skip) stay as they are, as in the search itself (routeSlotOptions offers them nothing).
   const fixed=new Set([...flexSlots.filter(k=>relicRules(pieces[k]?.gear)||relicRules(pick.pieces[k]?.gear)),...slotOrder.filter(k=>keptGear(pieces[k]))]);
   const open=slotOrder.map((k,i)=>i).filter(i=>!fixed.has(slotOrder[i]));
   // The materia part as text, remembered per candidate (the lists are scanned every round; the objects are the search's
   // own, so nothing is added to them). (near-bis-speed)
   const mks=new WeakMap(),mk=o=>{let t=mks.get(o);if(t===undefined){t=(o.melds||[]).map(Number).join();mks.set(o,t);}return t;};
   const same=(a,b)=>a.gear.id===b.gear.id&&mk(a)===mk(b);
   const cur=slotOrder.map(k=>{const row=pick.pieces[k];return {gear:row.gear,melds:[...(row.melds||[])],vec:routeVector(assess(row.gear,row.melds||[]).synced)};});
   if(cur.some(o=>!o.vec))return pick;
   let sum=cur.reduce((v,o)=>routeAddVec(v,o.vec),comparedGearStats.map(()=>0));
   const inRange=vec=>vec[si]>=range[0]&&vec[si]<=range[1];
   const scoreOf=routeScorer(),score=vec=>{const v={};for(let x=0;x<nk;x++)v[comparedGearStats[x]]=vec[x];return scoreOf(v,NO_STATS,NO_STATS)||0;};
   // A unique ring cannot be on both hands.
   const ringIdx=[slotOrder.indexOf('左戒'),slotOrder.indexOf('右戒')];
   const ringOk=(i,o,j=-1,p=null)=>{
    if(!ringIdx.includes(i))return true;
    const other=ringIdx[0]===i?ringIdx[1]:ringIdx[0],g=other===j?p.gear:cur[other].gear;
    return !(o.gear.id===g.id&&meldData[o.gear.id]?.[2]);
   };
   const diff=(a,b,c)=>{const v=new Array(nk);for(let x=0;x<nk;x++)v[x]=a[x]-b[x]+c[x];return v;};
   let now=score(sum);
   if(!inRange(sum))return pick;
   // Candidates per slot: the search's full list, plus every materia fill of the gear the slot holds now (the list
   // has one fill per swapped-in item, so a just-picked piece could not be re-filled, e.g. a +1 speed stone).
   const fills=new Map();
   const fillsOf=g=>{
    if(!fills.has(g)){const list=[];for(const st of routeMeldStates(g,[])){const s=st.stats;if(s)list.push({gear:g,melds:st.melds,vec:routeVector(s)});}fills.set(g,list);}
    return fills.get(g);
   };
   // Per slot and gear held: the search's list then every fill, without repeats of the same item and stats. A repeat
   // scores exactly as the first one and every comparison below is strict, so dropping it changes nothing; it only
   // stops a crafted piece's thousands of fills from being scored twice every round. (near-bis-speed)
   const cands=new Map();
   const candidatesOf=i=>{
    const key=i+'|'+cur[i].gear.id;let list=cands.get(key);
    if(!list){
     list=[];const seen=new Set();
     for(const src of [options[i],fillsOf(cur[i].gear)])for(const o of src){
      const sig=o.gear.id+'|'+o.vec.join(',');if(seen.has(sig))continue;seen.add(sig);list.push(o);
     }
     cands.set(key,list);
    }
    return list;
   };
   for(let round=0;round<24;round++){
    let best=null;
    // One slot; on the way, per slot and speed change keep the option that scores best on its own.
    const by=open.map(i=>{
     const m=new Map();
     for(const o of candidatesOf(i)){
      if(same(o,cur[i])||!ringOk(i,o))continue;
      const v=diff(sum,cur[i].vec,o.vec),sc=score(v),d=o.vec[si]-cur[i].vec[si];
      if(inRange(v)&&sc>now*(1+1e-9)&&(!best||sc>best.sc))best={sc,moves:[[i,o]],v};
      if(d){const had=m.get(d);if(!had||sc>had.sc)m.set(d,{o,sc});}
     }
     return m;
    });
    // Two slots that trade speed.
    if(!best)for(let a=0;a<open.length;a++)for(let b=a+1;b<open.length;b++){
     const i=open[a],j=open[b];
     for(const [da,x] of by[a])for(const [db,y] of by[b]){
      const s=sum[si]+da+db;if(s<range[0]||s>range[1])continue;
      // Each half alone is an upper bound on its share of the gain (gains roughly add): skip pairs that cannot win.
      if(x.sc+y.sc-now<=now*(1+1e-9))continue;
      if(!ringOk(i,x.o,j,y.o)||!ringOk(j,y.o,i,x.o))continue;
      const v=diff(diff(sum,cur[i].vec,x.o.vec),cur[j].vec,y.o.vec);
      const sc=score(v);if(sc>now*(1+1e-9)&&(!best||sc>best.sc))best={sc,moves:[[i,x.o],[j,y.o]],v};
     }
    }
    if(!best)break;
    for(const [i,o] of best.moves)cur[i]={gear:o.gear,melds:[...(o.melds||[])],vec:o.vec};
    sum=best.v;now=best.sc;
   }
   const top=now;
   // Put steps back, the cheapest first, while the target holds and the score stays within ROUTE_TIE of the top.
   for(;;){
    let best=null;
    for(const i of open){
     const k=slotOrder[i],row=pieces[k];if(!row?.gear||same(row,cur[i]))continue;
     const o={gear:row.gear,melds:[...(row.melds||[])],vec:routeVector(assess(row.gear,row.melds||[]).synced)};
     if(!o.vec||!ringOk(i,o))continue;
     const v=diff(sum,cur[i].vec,o.vec);if(!inRange(v))continue;
     const sc=score(v);if(sc>=top*(1-ROUTE_TIE)&&(!best||sc>best.sc))best={sc,i,o,v};
    }
    if(!best)break;
    cur[best.i]=best.o;sum=best.v;now=best.sc;
   }
   const next={...pick.pieces};
   slotOrder.forEach((k,i)=>{if(!fixed.has(k)&&!same(cur[i],pick.pieces[k]))next[k]={gear:cur[i].gear,choice:'',melds:[...cur[i].melds]};});
   // The search's own pick stays unless the exact totals agree that the tidy result is on target and not worse.
   const metrics=setMetrics(gearTotals(next).after);
   if(Math.round(metrics.gcd*100)!==Math.round(pick.metrics.gcd*100)||!(metrics.score>=pick.metrics.score*(1-ROUTE_TIE)))return pick;
   const steps=routeSteps(pieces,next);
   if(steps.length>pick.steps.length&&metrics.score<pick.metrics.score*(1+ROUTE_TIE))return pick;
   return {...pick,pieces:next,metrics,steps,maxLevel:Math.max(0,...steps.map(s=>s.level))};
  }
  // v1 :3823-3836
  // Cumulative GCD / score after each step, and steps that can be dropped without leaving the target.
  function finishRoute(route){
   const {pieces0,steps,target}=route,aim=Math.round(target*100);
   const apply=list=>{const p={...pieces0};for(const s of list)p[s.k]={gear:s.edit.gear,choice:'',melds:[...s.edit.melds]};return p;};
   for(const s of steps){
    const without=setMetrics(gearTotals(apply(steps.filter(x=>x!==s))).after);
    s.optional=route.reached&&steps.length>1&&Math.round(without.gcd*100)===aim&&!!without.score;
   }
   const ordered=[...steps.filter(s=>!s.optional),...steps.filter(s=>s.optional)];
   let done=[];
   for(const s of ordered){done=[...done,s];s.after=setMetrics(gearTotals(apply(done)).after);}
   route.steps=ordered;
   route.maxLevel=Math.max(0,...ordered.map(s=>s.level));
   return route;
  }
  // v1 :1926-1931
  function syncRepresentative(k,target,used){
   const keys=['d','w','c','t','s','h','n','p'];
   return C.filter(g=>g.slot===gearKind(k)&&g.il>dutyCap()&&actualPieceFilter(g)&&!g.custom&&!requiresThisClear(g)&&!used.has(g.id)&&(()=>{
    const q=assess(g).synced;return q&&keys.every(key=>(target[key]||0)===(q[key]||0));
   })()).sort((a,b)=>Number(b.market)-Number(a.market)||b.il-a.il||a.id-b.id)[0]||null;
  }
  // v1 :1677-1684
  // The meal written in the source sheet for preset i, or null when the sheet names none.
  function presetSourceMeal(i,d=dutyKey,j=gearJob){
   const sets=getPresets(d)[j]||[],p=sets[i];if(!p)return null;
   if(d==='cruiser'){const meal=cruiserMeal(p.sourceURL?.match(/[?&]s=([0-9A-Za-z]+)/)?.[1]);return meal?{meal,origin:'source'}:null;}
   const key=p.marketRoute?sets[p.marketRoute.baseline]?.key:p.key,[id,later]=rnFoodData.presets[key]||[];
   const meal=id&&foodById(id);if(!meal)return null;
   const swap=later&&rnFoodData.later[later];
   return {meal,origin:'source',later:swap?{id:Number(later),name:swap[0],il:swap[1],stats:swap[2]}:null};
  }
  // v1 :1687-1695
  // RN default when the sheet names none: the meal the most source sheets of this duty use (all jobs), HQ.
  function dutyDefaultMeal(d=dutyKey){
   if(!dutyDefaultMeals.has(d)){
    const count=new Map();
    for(const [j,sets] of Object.entries(getPresets(d)))sets.forEach((p,i)=>{const id=presetSourceMeal(i,d,j)?.meal.id;if(id&&rnFoodData.foods[id])count.set(id,(count.get(id)||0)+1);});
    const best=[...count].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]?.[0]||null;
    dutyDefaultMeals.set(d,best);
   }
   const id=dutyDefaultMeals.get(d);return id?{meal:foodById(id),origin:'default'}:null;
  }
  // v1 :1696
  const mealStatName=(key,job=gearJob)=>({c:'暴擊',h:'直擊',t:'信念',s:magicJob(job)?'詠速':'技速',n:'堅韌',p:'信仰'})[key];
  // v1 :1697
  const mealCounts=(id,job=gearJob)=>!!mealStatKeys[id]&&(id!==45||!magicJob(job))&&(id!==46||magicJob(job));
  // v1 :1700-1702
  // What each counted line of a meal adds to `values` here, and whether it reaches that line's cap.
  function mealFill(meal,values,job=gearJob){
   return (meal?.stats||[]).filter(([id])=>mealCounts(id,job)).map(([id,,cap])=>{const key=mealStatKeys[id],add=mealDelta(values||{},key,meal,job);return {key,add,cap,full:add>=cap};});
  }
  // v1 :1703
  const mealGain=(meal,values,job=gearJob)=>mealFill(meal,values,job).reduce((n,x)=>n+x.add,0);
  // v1 :1706-1721
  // The menu: per stat pair, only the highest-level TW HQ meal; pairs whose main line does nothing for the job are left out.
  function topMealsBySig(job=gearJob){
   if(!topMealCache.has(job)){
    const top=new Map();
    for(const id of Object.keys(rnFoodData.foods)){
     const meal=foodById(id),main=meal.stats[0]?.[0];
     if(!mealCounts(main,job)||(main===6&&!healerJob(job))||(main===19&&!tankJob(job)))continue;
     const sig=mealSig(meal),had=top.get(sig);
     if(!had||meal.il>had.il)top.set(sig,meal);
    }
    // A meal whose second line does nothing for this job is dropped when another meal has the same main line and a useful second one.
    const lines=m=>m.stats.filter(([id])=>mealCounts(id,job)).length;
    for(const [sig,m] of top)if(lines(m)<2&&[...top.values()].some(o=>o!==m&&o.stats[0][0]===m.stats[0][0]&&lines(o)>=2))top.delete(sig);
    topMealCache.set(job,top);
   }
   return topMealCache.get(job);
  }
  // v1 :1723-1727
  // Default for a reference: the sheet's stat pair, computed with the highest-level TW HQ meal of that pair.
  function resolveDefaultMeal(info,values,job=gearJob){
   if(!info)return info;
   const top=topMealsBySig(job).get(mealSig(info.meal))||topMealsBySig(job).get(mealSig(info.later));
   return top&&top!==info.meal?{...info,meal:top}:info;
  }
  // v1 :1749-1754
  function mealDelta(g,key,meal=activeCruiserMeal(),job=gearJob,level=roundedLevel(job)){
   const stat=meal?.stats.find(([id])=>mealStatKeys[id]===key&&(id!==45||!magicJob(job))&&(id!==46||magicJob(job)));
   if(!stat)return 0;
   const base=key==='t'||key==='p'?level.main:level.sub;
   return Math.min(stat[2],Math.floor(((g[key]||0)+base)*stat[1]/100));
  }
  // v1 :1755
  function mealAdjusted(g,key,meal=activeCruiserMeal()){return (g[key]||0)+mealDelta(g,key,meal);}
  // v1 :6152-6178
  function hydrateBuild(b){
   if(!b||b.v!==1||!supportedDuty(b.d)||!supportedJob(b.j)||typeof b.n!=='string'||!b.n.trim()||b.n.length>48||!Array.isArray(b.p)||!b.p.length||b.p.length>12)return null;
   const mode=buildGoal(b);if(mode===null||(mode==='shared'&&!makePlayerReference(b.base)))return null;
   const matching=/^preset:([1-9]\d?)$/.exec(mode),index=matching?Number(matching[1]):0,preset=presetsFor(b.d)[b.j]?.[index];
   if(typeof b.c!=='string'||(b.c&&(!/^\d\.\d{2}$/.test(b.c)||+b.c<1.75||+b.c>2.5)))return null;
   if(b.d!==dutyKey||b.j!==gearJob)return context({duty:b.d,job:b.j}).hydrateBuild(b);
   {
    const slots=jobSlots(),catalog=new Map(gearFor(b.j).map(g=>[g.id,g])),draft=blankPlan(),unique=new Set();
    for(const row of b.p){
     if(!Array.isArray(row)||row.length!==5)return null;
     const [i,id,m,q,choice]=row,k=slots[i];
     if(!Number.isInteger(i)||!k||draft.pieces[k]||!Number.isSafeInteger(id)||id<0||!Array.isArray(m)||m.length>5||!['','keep','skip'].includes(choice))return null;
     const kind=gearKind(k),syncExample=id===0&&mode!=='sync'?preset?.slots[k]?.generic:null;
     let g=syncExample?{id:-10000-i,n:'同步屬性示例（非實物）',il:(DUTIES[b.d][2]||760)+1,v:syncExample,slot:kind,simulated:true}:catalog.get(id);
     if(!g||g.slot!==kind)return null;
     if(meldData[g.id]?.[2]){if(unique.has(id))return null;unique.add(id)}
     if(m.some((x,i)=>!Number.isSafeInteger(x)||x<0||(x!==0&&!canMeld(g,i,x))))return null;
     if(q!==null){
      if(!g.custom||!q||typeof q!=='object')return null;
      const cfg=relicConfig(g,q);if(!cfg)return null;g=withRelic(g,cfg);
     }
     draft.pieces[k]={gear:g,choice,melds:m};
    }
    return draft;
   }
  }
  // v1 :3915
  function suggIlvl(g){const cap=dutyCap();return g.il&&Number.isFinite(cap)&&g.il>cap?'i'+g.il+' → 同步 i'+cap:g.il?'i'+g.il:''}
  // v1 :3942-3945
  function routeDamageText(start,end){
   const hit='單擊傷害 '+routeSigned(routePct(end.score,start.score));
   return start.gcd!==end.gcd?hit+'・出手速度 '+routeSigned(routePct(start.gcd,end.gcd)):hit;
  }
  // v1 :1073
  const traitHaste=()=>gearJob==='MNK'&&dutyInfo()[1]===70?15:gearJob==='SAM'&&dutyInfo()[1]===70?10:profiles[gearJob].haste||0;
  // v1 :1072
  const roundedLevel=(j=gearJob)=>levelData[dutyInfo()[1]];
  // v1 :1070
  const dutyCap=()=>dutyInfo()[2]??Infinity;
  // v1 :1069
  const dutyInfo=()=>DUTIES[dutyKey];
  // v1 :4118-4121
  function gcdGemName(id){
   const st=stones[id];
   return st?.[1]>0?labels[st[0]]+' '+(roman[st[2]]||st[2])+'（+'+st[1]+'）':'未鑲嵌';
  }
  // v1 :2001-2027
  function referenceGearDraft({allowExample=false}={}){
   if(goalMode==='shared'){
    const shared=playerReference()?.plan?.pieces;if(!shared)return null;
    const draft=blankPlan();
    for(const k of slotOrder){const row=shared[k];if(row?.gear&&!row.gear.simulated)draft.pieces[k]={gear:JSON.parse(JSON.stringify(row.gear)),choice:'',melds:[...(row.melds||[])]};}
    return draft;
   }
   const index=selectedPreset(),preset=getPresets()[gearJob]?.[index];if(!preset||goalMode==='sync')return null;
   const draft=blankPlan(),used=new Set(Object.values(preset.slots).map(x=>x.id).filter(id=>meldData[id]?.[2]));
   for(const k of slotOrder){
    const entry=preset.slots[k],kind=gearKind(k);if(!entry)continue;
    let g=C.find(g=>g.id===entry.id);
    if(entry.generic){
     g=syncRepresentative(k,entry.generic,used);
     if(!g&&allowExample)g={id:-10000-slotOrder.indexOf(k),n:'同步屬性示例（非實物）',il:Number.isFinite(dutyCap())?dutyCap()+1:760,v:entry.generic,slot:kind,simulated:true};
    }
    if(!g)continue;
    if(meldData[g.id]?.[2])used.add(g.id);
    if(entry.relic){
     const rules=relicRules(g),input=rules?.mode==='order'?Object.keys(entry.relic).sort((a,b)=>entry.relic[b]-entry.relic[a]):entry.relic;
     const config=relicConfig(g,input);
     if(config)g=withRelic(g,config);
    }
    draft.pieces[k]={gear:g,choice:'',melds:entry.melds||[]};
   }
   return draft;
  }
  // v1 :2028-2030
  function validReferenceGear(draft){
   return !!draft&&slotOrder.every(k=>{const row=draft.pieces[k];return row?.gear&&assess(row.gear,row.melds||[]).synced;});
  }
  for(const k of ['盾牌','頭','身體','手','腿','腳','耳環','項鍊','手鐲','戒指'])caps[k]=cfg.caps[dutyKey][k];caps.武器=weaponCaps(gearJob,dutyKey);
  const C=gearFor(gearJob);
  // Main route plus the easier one when the best needs a new relic or a savage / ultimate drop (v1 routeBundleGen :3858).
  function* routeBundleGen(){
   // One option list for all three passes: the cache is filled with every source allowed, then filtered.
   const optionCache=new Map();
   const full=yield* routeSearch({optionCache});
   let best=full,meldOnly=null;
   if(full.reached){
    meldOnly=yield* routeSearch({noSwap:true,nearest:false,optionCache,optionFilter:o=>o.kind!=='swap'});
    if(meldOnly.reached)best=routePick([full,meldOnly]);
   }
   let main=best,harder=null;
   if(best.reached&&best.maxLevel>=4){
    let easy=yield* routeSearch({levelOk:l=>l<4,nearest:false,optionCache,optionFilter:o=>o.level<4});
    // The materia-only route is easier still; take it when it scores as well (added after the v1 port: once the tidy
    // pass made the full route better, the easy pass could win over a materia-only route that beat it).
    if(meldOnly?.reached)easy=easy.reached?routePick([easy,meldOnly]):meldOnly;
    if(easy.reached&&easy.metrics.score>=best.metrics.score*(1-ROUTE_EASY)&&routeSig(easy)!==routeSig(best)){main=easy;harder=best;}
   }
   return {main,harder};
  }
  return {
   duty:dutyKey,job:gearJob,slots:jobSlots(),view:viewSlots(),labels:{...labels},caps:JSON.parse(JSON.stringify(caps)),catalog:C,dutyCap,roundedLevel,traitHaste,
   assess,canMeld,meldInfo,meldedValues,candidateStones,gearTotals,relicKnown,relicAttrs,relicRules,relicConfig,withRelic,optimizeRelic,
   teaGcd,townGcd,teaHitIndex,setMetrics,mealDelta,mealAdjusted,mealFill,mealGain,mealCounts,mealStatName,topMealsBySig,presetSourceMeal,dutyDefaultMeal,resolveDefaultMeal,
   subStatRates,statBase,statTierValue,statTierSteps,statRateText,statTierText,
   itemRoute,routeNeed,requiresThisClear,savageFinalWeapon,blockedAsUpgrade,syncRepresentative,referenceGearDraft,validReferenceGear,getPresets,presetPiece,sourcePiece,slotReference,selectedGoal,replacementTargetGcd,trackedSavageTarget,
   fitGcdOptions,findGcdFit,easierAlternatives,slotPicks,emptyMeldSockets,fillMelds,supplySockets,routeLevelOf,routeScorer,routeSlotOptions,routeMeldStates,routeSpeedRange,routeSteps,routeSearch,finishRoute,routeStoneText,gcdGemName,
   route:opts=>routeDrain(routeSearch({...opts,sourceOk:opts?.optionFilter||null})),routeBundle:()=>routeDrain(routeBundleGen()),routeBundleGen,
   hydrateBuild,suggIlvl,routeDamageText,uniqueRingConflict,
   weaponCaps,dutyInfo,savageFinalWeapon,alongSavageRoute,slotGear,
  };
 }
 // 魔晶石備料 (v1 meldSupply :1223): for sockets using one stone with success chances ps, the average number used and
 // how many to have so that the whole lot is enough with the given chance.
 function meldSupply(ps,confidence=.90){
  let known=0,dist=[1];
  for(const p of ps){
   if(p===1){known++;continue}
   let mass=0;const next=new Float64Array(1201);
   for(let i=1;i<next.length;i++){mass=(dist[i-1]||0)+(1-p)*mass;next[i]=p*mass}
   dist=next;
  }
  let q=0,cdf=0;
  for(;q<dist.length;q++){cdf+=dist[q];if(cdf+1e-12>=confidence)break}
  return {mean:ps.reduce((s,p)=>s+1/p,0),count:known+q};
 }
 // Stones to have for the given sockets (supplySockets rows): [{id,mean,count,over}] by stone, and sockets without a rate.
 function meldSupplyList(sockets){
  const pools=new Map();let unknown=0;
  for(const {id,p} of sockets){if(!p){unknown++;continue}if(!pools.has(id))pools.set(id,[]);pools.get(id).push(p)}
  const groups=Math.max(1,[...pools.values()].filter(ps=>ps.some(p=>p<1)).length),confidence=1-.10/groups;
  return {unknown,over:sockets.some(s=>s.p&&s.p<1),rows:[...pools.entries()].sort((a,b)=>b[0]-a[0]).map(([id,ps])=>({id,...meldSupply(ps,confidence),n:ps.length,over:ps.some(p=>p<1)}))};
 }
 // A shared build as a comparison set: its pieces and summed synced values (v1 makePlayerReference :6100).
 function makePlayerReference(b){
  if(!b||typeof b.j!=='string'||!supportedJob(b.j)||!supportedDuty(b.d)||!Array.isArray(b.p)||b.p.some(r=>!Array.isArray(r)||r[1]<=0))return null;
  const record={v:b.v,d:b.d,j:b.j,n:b.n,g:'author',c:b.c,p:b.p};
  const c=context({duty:b.d,job:b.j}),p=c.hydrateBuild(record);if(!p)return null;
  if(c.slots.length!==Object.keys(p.pieces).length)return null;
  const values={};
  for(const k of c.slots){
   const r=p.pieces[k],v=r&&c.assess(r.gear,r.melds).synced;
   if(!v)return null;
   for(const key of Object.keys(v))values[key]=(values[key]||0)+v[key];
  }
  return {record,plan:p,values};
 }
 return {VERSION,searchKey,NAME_MAX,NAME_URL_MSG,NAME_LONG_MSG,nameProblem,nameHasUrl,cleanName,context,makePlayerReference,buildCode,readBuildCode,shortCode,TC_PATCH,TC_PATCHES,buildPatch,tcPatchURL,meldSupply,meldSupplyList,shareHash,pasteCode,buildGoal,supportedDuty,supportedJob,duties:DUTIES,levelData,profiles,
  foodById,cruiserMeal,fmt,ratePct,routePct,routeSigned,pctSign,keptGear,gearKind,comparedGearStats,
  // Also used by bis-check.html directly.
  SLOT_VIEW,gearFor,presetsFor,tankJob,mainLabel,magicJob,healerJob,occultRaidBase,actualPieceFilter,tcAllowed,tcInfo:TC,isFruReward,stoneStats,roman,tomeCost,equalGearStats,blankPlan,
  ROUTE_TIE,ROUTE_EASY,ALT_MAX_LOSS,ALT_PER_SLOT,routeLevelNames,routeDrain,mealStatKeys,mealSig,verifiedTwGear,followsGraduationSockets,routePick,routeSig};
}
root.BisCore={VERSION,create};
})(typeof globalThis!=='undefined'?globalThis:window);
