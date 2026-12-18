"""names.json → rn-names.js（全站共用的職業與分組名稱讀取）。

用法：python tools/build_names.py        產生 rn-names.js
      python tools/build_names.py --check 只檢查 rn-names.js 是否和 names.json 一致（不一致時結束碼 1）
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

JS = r"""/* 由 tools/build_names.py 從 names.json 產生，不要手改。 */
(function(){
'use strict';
var DATA=/*DATA*/;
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
"""


def build():
    data = json.loads((ROOT / 'names.json').read_text(encoding='utf-8'))
    data.pop('_comment', None)
    codes = [j['code'] for j in data['jobs']]
    assert len(codes) == len(set(codes)) == 21, '職業代碼要剛好 21 個且不重複'
    seen = {}
    for j in data['jobs']:
        for k in [j['code'], j['name'], j['stored'], *j['aliases']]:
            assert seen.setdefault(k, j['code']) == j['code'], f'名稱「{k}」同時指到 {seen[k]} 和 {j["code"]}'
    return JS.replace('/*DATA*/', json.dumps(data, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    out = ROOT / 'rn-names.js'
    js = build()
    if '--check' in sys.argv:
        ok = out.exists() and out.read_text(encoding='utf-8').replace('\r', '') == js  # 不管 git 換行轉換
        print('rn-names.js 和 names.json 一致' if ok else 'rn-names.js 過期：請跑 python tools/build_names.py')
        sys.exit(0 if ok else 1)
    out.write_text(js, encoding='utf-8', newline='\n')
    print('寫入', out.name)
