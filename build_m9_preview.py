"""Build the 7.4 planning snapshot from the public workbook transcription.
No live requests at runtime. Retail availability is intentionally not implied.
"""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = 'https://raw.githubusercontent.com/cycleapple/xiv-tc-gear/main/src/lib/data/'
HEAVY = 'https://cycleapple.github.io/xiv-tc-battle-guide/savage/heavy/gearing/'
JOBS = 'PLD WAR DRK GNB WHM SCH AST SGE MNK DRG NIN SAM RPR VPR BRD MCH DNC BLM SMN RDM PCT BLU'.split()
NAMES = '騎士 戰士 暗黑騎士 絕槍戰士 白魔法師 學者 占星術士 賢者 武僧 龍騎士 忍者 武士 奪魂者 毒蛇劍士 吟遊詩人 機工士 舞者 黑魔法師 召喚師 赤魔法師 繪靈法師'.split()
BY_NAME = dict(zip(NAMES, JOBS))
BY_NAME['鐮刀師'] = 'RPR'
ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

def fetch(url):
    with urlopen(Request(url, headers={'User-Agent':'RaidNotes-data-refresh'}), timeout=25) as response:
        return response.read().decode('utf8')

def decode(code):
    n = 0
    for c in code:
        n = n * 62 + ALPHABET.index(c)
    def read(base):
        nonlocal n
        n, v = divmod(n, base)
        return v
    assert read(4) == 2
    job = JOBS[read(22)]
    assert read(4) == 3
    food = read(100000)
    food_hq = read(2)
    gear = []
    for i in range(12):
        item, count = read(100000), read(6)
        gear.append([item, [[read(7), read(12)+1] for _ in range(count)]])
    assert not n
    return job, food, gear

def plain(s):
    return unescape(re.sub(r'<[^>]*>', ' ', s)).replace('\u200b','').strip()

def rows(html):
    group = ''
    for tag, raw in re.findall(r'<(h[34]|tr)\b[^>]*>(.*?)</\1>', html, re.S):
        if tag == 'h4':
            group = plain(raw)
        if tag != 'tr':
            continue
        code = re.search(r'xiv-tc-gear/\?s=([A-Za-z0-9]+)',raw)
        if not code:
            continue
        cells = [plain(v) for v in re.findall(r'<td[^>]*>(.*?)</td>',raw,re.S)]
        if len(cells)==5:
            group,stage,speed,_,notes=cells
        elif len(cells)==4:
            stage,speed,_,notes=cells
        else:
            raise ValueError(cells)
        yield group,stage,speed,notes,code[1]

def targets(group):
    if '坦克' in group: return JOBS[:4]
    if '4治療' in group: return JOBS[4:8]
    if group=='白魔／賢者': return ['WHM','SGE']
    return [BY_NAME[group]]

def family(g):
    name,il=g['name'],g['ilvl']
    if il==770: return 'craft' if g['canBeHq'] else 'normal'
    if il==775 and ('Runaway' in name or g['acquisitionSource']==1): return 'extreme'
    if il==780: return 'tome'
    if il==790: return 'tome+' if name.startswith('Augmented ') else 'raid'
    if il==795 and name.startswith("Grand Champion"): return 'raid'
    return 'other'

def generate():
    with ThreadPoolExecutor(max_workers=3) as pool:
        html, raw, tr = pool.map(fetch,[HEAVY,ROOT+'items-data.json',ROOT+'tc-items.json'])
    gear={g['rowId']:g for g in json.loads(raw)}
    tc=json.loads(tr)
    out={j:[] for j in JOBS[:-1]}
    items={}
    def item(g):
        i=g['rowId']; zh=tc.get(str(i))
        items[i]=[zh or g['name'],g['ilvl'],family(g),g['materiaSlotCount'],bool(zh),g['icon']['url']]
    def weapon(src,job,off=False):
        slot='offHand' if off else 'mainHand'
        f=family(src)
        opts=[g for g in gear.values() if job in g['classJobs'] and g['ilvl']==src['ilvl'] and family(g)==f
              and g['equipSlotCategory'][slot]
              and not (f=='extreme' and g['name'].startswith('Phantom'))]
        assert len(opts)==1,(src['name'],job,slot,[g['name'] for g in opts])
        return opts[0]
    for group,stage,speed,note,code in rows(html):
        author,food,pieces=decode(code)
        assert all(i==0 or i in gear for i,_ in pieces)
        count=re.search(r'點數合計\s*[:：]\s*(\d+)',note)
        weeks=re.search(r'畢業週數\s*[:：]\s*(\d+)',note)
        food_name=re.search(r'食物\s*[:：]\s*([^\s。]+)',note)
        paths=[]
        for keyword in ['必選兌換','可選替換']:
            m=re.search(keyword+r'\s*[:：]\s*(.*?)(?=\s+(?:相容性|補充\d*|備註|必選兌換|無可選替換|可選替換)\s*[:：]|$)',note)
            text=m[1].strip(' ;；。') if m else ''
            # Structured factual slot names only, with coupled swaps retained below.
            parts=list(dict.fromkeys(re.findall(r'頭部|衣服|身體|手套|褲子|鞋子|耳[飾墜夾]|項[鍊鏈環]|手鐲|戒指|武器|馬褲',text)))
            paths.append([parts, '同時' in text or '+' in text, '770HQ' in text])
        for j in targets(group):
            slots=[]
            for i,(ident,melds) in enumerate(pieces):
                if not ident and not(i==1 and j=='PLD' and author!='PLD'):
                    slots.append(None);continue
                og=gear[ident] if ident else gear[pieces[0][0]]
                translated=i in (0,1) and (j!=author or not ident)
                g=weapon(og,j,i==1) if translated else og
                item(g)
                assert j in g['classJobs'],(j,i,g['name'])
                slots.append([g['rowId'],None if translated else melds])
            assert sum(x is not None for x in slots)==(12 if j=='PLD' else 11)
            out[j].append(dict(stage='prog' if '開荒' in stage else 'bis',gcd=f'{float(speed):.2f}',food=food_name[1] if food_name else '',points=int(count[1]) if count else None,weeks=int(weeks[1]) if weeks else None,required=paths[0],alternatives=paths[1],gear=slots,sourceJob=author,preferred='推薦' in stage))
    assert all({p['stage'] for p in q}=={'prog','bis'} for q in out.values())
    data=dict(jobs=dict(zip(JOBS,NAMES)),sets=out,items=items)
    Path('m9-preview-data.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print('preview sets',sum(map(len,out.values())),'items',len(items),'TC names',sum(v[4] for v in items.values()))
if __name__=='__main__': generate()
