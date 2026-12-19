"""中重量級零式各 GCD 的開荒套（固定團同一份解碼後的原表）。

assemble.py 把它寫進 bis-check.html 的 #rnCruiserProg 和 v2 的 bis-data.<雜湊>.json；
tools/bis-compare-ui.test.mjs 用 `python cruiser_prog.py` 取得同一份 JSON。
"""
import json, re, os, sys
from pathlib import Path

W=str(Path(__file__).resolve().parent)+os.sep

def cruiser_prog_catalog():
    # Use the same decoded source sets as Fixed Team, not a separate hand-maintained catalog.
    details=Path(W+'sched_bis_details.js').read_text(encoding='utf8')
    table=Path(W+'sched_loot.js').read_text(encoding='utf8')
    def packed(source, key):
        return json.loads(re.search(r'^const '+key+r'=(.+);$',source,re.M).group(1))
    jobs=packed(details,'BIS_TW_JOB_CODES')
    melds=packed(details,'BIS_TW_MELDS')
    item_meta=packed(details,'BIS_TW_ITEMS')
    weapons=packed(details,'BIS_TW_SHARED_WEAPONS')
    phases=packed(table,'LOOT_M5_PROG')
    reference_jobs=list(packed(table,'LOOT_M5_BIS'))
    assert len(jobs)==len(reference_jobs)==len(phases)
    stone_ids=((41759,41772),(41758,41771),(41760,41773),(41768,41781),(41769,41782),(41761,41774),(41757,41770))
    result={}
    for job, label in zip(jobs, reference_jobs):
        builds={}
        for label_speed, key, _ in phases[label]:
            speed=format(float(label_speed.split('/')[-1]),'.2f')
            if key in builds: continue
            raw=melds[key]
            assert len(raw)==12
            shared=weapons.get(key+'|'+job)
            loadout=[]
            for i,(item,slots) in enumerate(raw):
                if shared and i<2:item,slots=shared[i]
                if i==1 and job!='PLD':continue
                slot=0 if i==0 else 6 if i==1 else i-1 if i<=6 or job!='PLD' else i
                slots=slots or []
                assert item and all(grade in (11,12) for _,grade in slots),(job,key,i)
                loadout.append([slot,item,[stone_ids[stat][grade-11] for stat,grade in slots],None,''])
            assert len(loadout)==(12 if job=='PLD' else 11)
            slots_names=('武器','盾牌','頭','身體','手','腿','腳','耳環','項鍊','手鐲','戒指','戒指')
            tome_parts=list(dict.fromkeys(slots_names[i] for i,(item,_) in enumerate(raw)
                           if item and i!=1 and item_meta.get(str(item),[None,0])[1]==750))
            builds[key]={'speed':speed,'code':key,'pieces':loadout,'tome':tome_parts}
        result[job]=list(builds.values())
    return json.dumps(result,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    print(cruiser_prog_catalog())
