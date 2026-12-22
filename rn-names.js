/* 由 tools/build_names.py 從 names.json 產生，不要手改。 */
(function(){
'use strict';
var DATA={"version":1,"jobs":[{"code":"PLD","role":"tank","name":"騎士","short":"騎士","stored":"騎士","aliases":[]},{"code":"WAR","role":"tank","name":"戰士","short":"戰士","stored":"戰士","aliases":[]},{"code":"DRK","role":"tank","name":"暗黑騎士","short":"暗黑","stored":"暗黑騎士","aliases":[]},{"code":"GNB","role":"tank","name":"絕槍戰士","short":"絕槍","stored":"絕槍戰士","aliases":[]},{"code":"WHM","role":"healer","name":"白魔法師","short":"白魔","stored":"白魔法師","aliases":["白魔道士"]},{"code":"SCH","role":"healer","name":"學者","short":"學者","stored":"學者","aliases":[]},{"code":"AST","role":"healer","name":"占星術師","short":"占星","stored":"占星術士","aliases":["占星術士","占星術司"]},{"code":"SGE","role":"healer","name":"賢者","short":"賢者","stored":"賢者","aliases":[]},{"code":"MNK","role":"melee","name":"武僧","short":"武僧","stored":"武僧","aliases":[]},{"code":"DRG","role":"melee","name":"龍騎士","short":"龍騎","stored":"龍騎士","aliases":[]},{"code":"NIN","role":"melee","name":"忍者","short":"忍者","stored":"忍者","aliases":[]},{"code":"SAM","role":"melee","name":"武士","short":"武士","stored":"武士","aliases":[]},{"code":"RPR","role":"melee","name":"奪魂者","short":"奪魂","stored":"釤鐮客","aliases":["釤鐮客","鐮刀士"]},{"code":"VPR","role":"melee","name":"毒蛇劍士","short":"毒蛇","stored":"蝰蛇劍士","aliases":["蝰蛇劍士"]},{"code":"BRD","role":"ranged","name":"吟遊詩人","short":"詩人","stored":"吟遊詩人","aliases":[]},{"code":"MCH","role":"ranged","name":"機工士","short":"機工","stored":"機工士","aliases":[]},{"code":"DNC","role":"ranged","name":"舞者","short":"舞者","stored":"舞者","aliases":[]},{"code":"BLM","role":"caster","name":"黑魔道士","short":"黑魔","stored":"黑魔法師","aliases":["黑魔法師"]},{"code":"SMN","role":"caster","name":"召喚士","short":"召喚","stored":"召喚師","aliases":["召喚師","召喚魔法師"]},{"code":"RDM","role":"caster","name":"赤魔道士","short":"赤魔","stored":"赤魔法師","aliases":["赤魔法師"]},{"code":"PCT","role":"caster","name":"繪靈法師","short":"繪靈","stored":"繪靈法師","aliases":[]}],"tiers":{"cruiser":{"label":"中重量級","alternatives":["中重量級","次重量級"],"confirmed":false,"note":"站主 12/18 暫定，待遊戲內確認"}},"copy":{"account_when":"建立固定團或揪團群組時，再填遊戲 ID 和主職（個人設定，約 1 分鐘）；拿到邀請連結可以直接加入。"},"copy_pages":{"account_when":["index.html","pool.html","sched.html"]},"terms":[{"use":"職責","avoid":["看誰的"],"where":"時間軸筆記的職責選單：頁首和捲動後黏在頂端的精簡列"},{"use":"M8S 範例筆記","avoid":["看完成的範例（M8S）","跟著 M8S 練一次"],"title_in":["m8s-tour.html"],"where":"M8S 範例的入口（首頁、功能導覽）和範例頁的 <title>、<h1>"}]};
var by={},byCode={};
DATA.jobs.forEach(function(j){
  byCode[j.code]=j;
  [j.code,j.name,j.stored].concat(j.aliases).forEach(function(k){if(k&&!by[k])by[k]=j});
});
function find(x){
  if(x==null)return null;
  var k=String(x).trim();
  return by[k]||by[k.toUpperCase()]||null;
}
window.RNNames={
  data:DATA,
  find:find,
  /* 畫面顯示用：認得代碼、現行名稱、存檔用的舊名和別名；不認得的原樣回傳 */
  label:function(x){var j=find(x);return j?j.name:(x==null?'':String(x))},
  short:function(x){var j=find(x);return j?j.short:(x==null?'':String(x))},
  code:function(x){var j=find(x);return j?j.code:''},
  /* 送給 Worker／存進 D1 的值：一律用舊名，Worker 只認這一組 */
  stored:function(x){var j=find(x);return j?j.stored:(x==null?'':String(x))},
  same:function(a,b){var x=find(a),y=find(b);return !!x&&x===y},
  /* 副本筆記頁的 JOBS（以代碼為 key）：名稱和簡稱改從名稱表讀 */
  relabel:function(jobs){Object.keys(jobs||{}).forEach(function(c){var j=byCode[c];if(j&&jobs[c]){jobs[c].n=j.name;jobs[c].s=j.short}});return jobs},
  tier:function(k){var t=DATA.tiers[k];return t?t.label:''}
};
})();
