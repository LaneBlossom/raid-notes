"""Additional high-end blank sheets sourced from pinned Cactbot timelines.

The alliance and tower sheets describe one eight-player party only. Timeline
offsets are per encounter, never the source's synthetic multi-encounter clocks.
"""
import collections
import json
import re
from pathlib import Path

from gen2 import _pairs, tr, walk, fmt
from gen_cb import trigger_tags, CIRC

ROOT = Path(__file__).resolve().parent
REV = '36b206c78a6615bbedfaa9e0b74be24e0d2a9175'
CATALOG = {
    'valigarmanda-ex': ('極 艷翼蛇鳥殲滅戰', '7.0 極神', 'trial/valigarmanda-ex'),
    'zoraal-ja-ex': ('極 佐拉加殲滅戰', '7.0 極神', 'trial/zoraal-ja-ex'),
    'queen-eternal-ex': ('極 永恆女王殲滅戰', '7.1 極神', 'trial/queen-eternal-ex'),
    'zelenia-ex': ('極 澤蓮尼亞殲滅戰', '7.2 極神', 'trial/zelenia-ex'),
    'necronx-blank': ('極永恆黑暗', '7.3 極神', 'trial/necron-ex'),
    'seiryu-un': ('幻 青龍征魂戰', '7.3 幻巧', 'trial/seiryu-un'),
    'cloud-of-darkness-chaotic': ('滅 黑暗之雲激鬥戰', '24 人・滅本', 'alliance/cloud_of_darkness_chaotic'),
    'forked-tower-blood': ('兩歧塔 力之塔', '新月島：南征之章・最多 48 人', 'eureka/occult_crescent_south_horn'),
}
EXTREME_SHEETS = {'vali': 'valigarmanda-ex', 'zoraal': 'zoraal-ja-ex',
                  'queen': 'queen-eternal-ex', 'zelenia': 'zelenia-ex'}
MULTI_PARTY = {'cloud-of-darkness-chaotic', 'forked-tower-blood'}
# Cactbot keeps some phases on disconnected synthetic clocks to wait for the
# actual transition. Give each such segment its own local axis, not a made-up
# combat time spanning those transitions.
SYNTHETIC_PHASES = {
    'valigarmanda-ex': {0: '開場・火與小怪', 1000: '小怪後轉場', 2000: '雷階段', 3000: '冰階段', 4000: '最後階段'},
    'queen-eternal-ex': {0: '第一階段', 1000: '第二階段'},
}
TOWER = {'Demon Tablet':'惡魔板', 'Dead Stars':'星頭三兄弟',
         'Pronged Passage (Bridges)':'橋段', 'Marble Dragon':'大理石龍', 'Magitaur':'魔陶洛斯'}

def js(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))

def source_link(slug):
    if slug == 'necronx-blank':
        return 'https://github.com/OverlayPlugin/cactbot/blob/main/ui/raidboss/data/07-dt/trial/necron-ex.txt'
    return f'https://github.com/OverlayPlugin/cactbot/blob/{REV}/ui/raidboss/data/07-dt/{CATALOG[slug][2]}.txt'

def replace(s, pat, value):
    s, n = re.subn(pat, lambda _: value, s, count=1, flags=re.S)
    if n != 1:
        raise ValueError(pat)
    return s

def prep_timeline(slug):
    file = CATALOG[slug][2].split('/')[-1]
    txt = (ROOT / 'cb' / (file+'.txt')).read_text(encoding='utf8')
    ts = (ROOT / 'cb' / (file+'.ts')).read_text(encoding='utf8')
    pats = _pairs(ts, 'tc')
    tags = trigger_tags(ts)
    if slug == 'forked-tower-blood':
        parts = re.split(r'^### (.+)$', txt, flags=re.M)
        sections = [(TOWER[k], v) for k, v in zip(parts[1::2], parts[2::2]) if k in TOWER]
        assert len(sections)==5
    elif slug in SYNTHETIC_PHASES:
        phases = SYNTHETIC_PHASES[slug]
        clocks = list(phases)
        chunks = dict.fromkeys(clocks, '')
        for line in txt.splitlines():
            clock = re.match(r'^(\d+(?:\.\d+)?) ', line)
            if clock:
                raw = float(clock[1])
                key = max(start for start in clocks if start<=raw)
                chunks[key] += line+'\n'
        sections = [(title, chunks[start]) for start, title in phases.items()]
    else:
        sections = [(CATALOG[slug][0], txt)]
    groups, hints = [], {}
    for phase, (title, section) in enumerate(sections, 1):
        # Encounter headers put ignored/ability documentation before actual tower data.
        numbers = '\n'.join(l for l in section.splitlines() if re.match(r'^\d', l))
        m = re.search(r'^(\d+(?:\.\d+)?) ', numbers, re.M)
        anchor = list(SYNTHETIC_PHASES[slug])[phase-1] if slug in SYNTHETIC_PHASES else float(m[1]) if len(sections)>1 else 0
        events = [e for e in walk(numbers) if e[0]>=anchor]
        assert len(events)>=(2 if slug in SYNTHETIC_PHASES else 8) and all(a[0]<=b[0] for a,b in zip(events,events[1:])), title
        assert 0<events[-1][0]-anchor<1200, title
        names = [tr(e[1],pats) for e in events]
        totals, repeats, time_keys = collections.Counter(names), collections.Counter(), collections.Counter()
        out=[]
        for (t, _, ids, _, _), name in zip(events,names):
            repeats[name]+=1
            full=name + (' '+CIRC[repeats[name]-1] if 1<totals[name]<=len(CIRC) else '')
            clock=fmt(t-anchor)
            out.append(dict(t=clock,m=full,c=[]))
            time_keys[clock]+=1
            row_key=f'{phase}-{clock}'+(f'#{time_keys[clock]}' if time_keys[clock]>1 else '')
            semantic=list(dict.fromkeys(tag for key in ids for tag in tags.get(key,[])))
            if semantic:
                hints[row_key]=semantic
        for i in range(0,len(out),9):
            g=dict(g=title if i==0 else out[i]['m'],rows=out[i:i+9])
            if i==0:
                g['part']=title
            groups.append(g)
    return groups,hints,[name for name,_ in sections] if len(sections)>1 else []

def sheet(slug):
    name,label,_=CATALOG[slug]
    head=name+' 空白筆記'
    if slug=='necronx-blank':
        s=(ROOT/'necronx.html').read_text(encoding='utf8')
        data=(ROOT/'necronx'/'data.before-mit.js').read_text(encoding='utf8')
        assert all('c:[]' in l for l in data.splitlines() if l.strip().startswith('{t:'))
        s=replace(s,r'const data = \[.*?\n\];',data.strip())
        s=replace(s,r'<div class="blanknote">.*?</div>','<div class="blanknote"><b>空白筆記</b>：保留王的時間軸，不帶預排減傷。可以自行編輯或貼文字排減傷。</div>')
        s=replace(s,r'const HINTS=\[[^\n]*\];','const HINTS=[];')
        s=s.replace('necronxb-', 'necronempty-').replace('NECRONXB1:', 'NECRONEMPTY1:')
        s=replace(s,r'const PALT=\[[^\n]*?\];','const PALT=["NECRONXB1:"];')
    else:
        s=(ROOT/'m1s.html').read_text(encoding='utf8')
        groups,hints,parts=prep_timeline(slug)
        s=replace(s,r'const data = \[.*?\n\];','const data = '+js(groups)+';')
        s=replace(s,r'const HINT_T=\{[^\n]*\};','const HINT_T='+js(hints)+';')
        s=s.replace('m1sb-',slug.replace('-','')+'-').replace('M1SB1:',slug.replace('-','').upper()+'1:').replace('M1S空白筆記_',head+'_')
        detail='時間以進入該場戰鬥為 00:00；隨機機制只列其中一條路線，時間以你這場為準。'
        if parts:
            detail='開場和各階段轉場都各自從 00:00 起算。轉場與階段順序以你這場為準。' if slug in SYNTHETIC_PHASES else '每個王和橋段各從 00:00 起算。隨機分支只列其中一條路線，時間會隨場次變動。'
            s=s.replace('aria-label="範圍" hidden','aria-label="範圍"',1)
            buttons=''.join(f'<button id="s-{i}" data-span="{i}" aria-pressed="false">{p}</button>' for i,p in enumerate(parts,1))
            s=replace(s,r'(<button id="s-all"[^>]*>全部</button>)','<button id="s-all" data-span="all" aria-pressed="true">全部</button>'+buttons)
            s=replace(s,r'sp=\{all:"全部"[^}]*\}','sp='+js(dict(all='全部',**{str(i):p for i,p in enumerate(parts,1)})))
        if slug in MULTI_PARTY:
            detail+=' 減傷欄只記自己這一小隊的 8 個站位，不是全聯盟。'
        s=replace(s,r'<p class="sub">.*?</p>','<p class="sub">'+detail+'</p>')
        if slug in MULTI_PARTY:
            s=s.replace('排全隊視角','排本小隊視角').replace('排整隊的減傷軸','排本小隊的減傷軸').replace('開始排整隊的軸','開始排本小隊的軸')
    s=replace(s,r'<title>[^<]*</title>',f'<title>{head}｜Raid Notes</title>')
    s=replace(s,r'<div class="eyebrow">[^<]*</div>',f'<div class="eyebrow">{label}・空白筆記</div>')
    s=replace(s,r'<h1>.*?</h1>',f'<h1>{head} <span id="h-role">· 全隊</span></h1>')
    s=replace(s,r'<p class="endnote">.*?</p>',f'<p class="endnote">時間軸根據 <a href="{source_link(slug)}">cactbot 原始資料</a>整理。分支、轉場和實際判定時間以遊戲為準。</p>')
    return s
