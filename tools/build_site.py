"""組裝網站並記下來源版本。

用法：
  python tools/build_site.py <輸出資料夾>            # 預覽／檢查用；工作樹有未提交改動也會組，但會記在 build-info.json
  python tools/build_site.py <輸出資料夾> --release  # 發布用；工作樹不乾淨就拒絕組裝

組裝本身仍由 assemble.py 負責；這支只在組裝前後做兩件事：
  1. 讀 build-src 的 git 狀態（commit、分支、是否有未提交改動）。
  2. 組裝成功後在輸出資料夾寫 build-info.json，並印出 main 提交訊息要帶的來源行。
  3. 刪掉 RETIRED 裡已經停用的舊檔（組裝不會覆蓋它們，輸出資料夾是 main 時會一直留著）。
  4. BiS v2 的共用資料檔 bis-data.<hash>.json：留「這一版＋上一版」兩個，更舊的才刪（prune_bis_data）。
  5. 本站建議配裝檔 bis-own/<副本>.<hash>.json：同樣留「這一版＋上一版」（keep_bis_own），舊頁切副本才讀得到。
"""
import argparse, datetime, json, os, re, subprocess, sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent
INFO_NAME = 'build-info.json'
# 已經停用、組裝不再產生的檔案。輸出資料夾（main）裡還有的話就刪掉；
# 刪之前確認輸出裡沒有任何頁面、程式或樣式還提到它，有的話停下來。每一項都要寫原因。
RETIRED = {
    'rn-direct-guide.js': '2026-12-18 導覽 A 拿掉逐步導覽，頁面不再引用',
    'rn-direct-guide.css': '同上',
}
_TEXT = ('.html', '.js', '.css', '.json', '.webmanifest')


def retire(out):
    """回傳刪掉的檔名；還有人引用就中止，不刪任何檔。"""
    present = [n for n in RETIRED if (out / n).is_file()]
    if not present:
        return []
    users = {}
    for f in out.rglob('*'):
        if f.is_file() and f.suffix in _TEXT and f.name not in RETIRED and f.name != INFO_NAME:
            t = f.read_text(encoding='utf-8', errors='replace')
            for n in present:
                if n in t:
                    users.setdefault(n, f.relative_to(out).as_posix())
    if users:
        raise SystemExit('停用的檔案還有人引用，沒有刪：' + '、'.join('%s（%s）' % kv for kv in users.items()))
    for n in present:
        (out / n).unlink()
    return present


BIS_DATA_GLOB = 'bis-data.*.json'
_BIS_DATA_SRC = re.compile(r'<script src="bis-data-load\.js(?:\?v=[0-9A-Za-z]+)?" data-src="(bis-data\.[0-9a-f]{12}\.json)"')


def bis_data_in_use(out):
    """輸出資料夾裡 bis-compare.html／bis-set.html 正在讀的資料檔名（沒有就是 None）。"""
    names = set()
    for page in ('bis-compare.html', 'bis-set.html', 'bis-sources.html', 'bis-quick.html'):
        f = out / page
        if f.is_file():
            names.update(_BIS_DATA_SRC.findall(f.read_text(encoding='utf-8', errors='replace')))
    if len(names) > 1:
        raise SystemExit('bis-compare.html 和 bis-set.html 讀的資料檔不一樣：' + '、'.join(sorted(names)))
    return next(iter(names), None)


def prune_bis_data(out, previous):
    """留下這次組出來的資料檔和上一版（組裝前頁面在讀的那個），更舊的刪掉；回傳刪掉的檔名。

    新版剛上線時，還開著舊頁的人會去讀上一版的資料檔；一次刪光他們就會看到錯誤，所以上一版一定要留。
    """
    current = bis_data_in_use(out)
    present = sorted(f.name for f in out.glob(BIS_DATA_GLOB))
    if current is None:
        if present:
            raise SystemExit('頁面沒有讀 bis-data 資料檔，但輸出裡有 ' + '、'.join(present) + '，沒有刪，請先查組裝')
        return []
    if current not in present:
        raise SystemExit('頁面要讀的 ' + current + ' 不在輸出資料夾，組裝有問題')
    keep = {current} | ({previous} if previous else set())
    gone = [n for n in present if n not in keep]
    for n in gone:
        (out / n).unlink()
    left = sorted(f.name for f in out.glob(BIS_DATA_GLOB))
    # 保險：這一版一定在；組裝前就有的上一版也一定還在（不會一次把舊檔全刪光）
    if current not in left or (previous and previous in present and previous not in left):
        raise SystemExit('bis-data 資料檔保留出錯：' + '、'.join(left))
    return gone


BIS_OWN_DIR = 'bis-own'
_BIS_OWN_HAS = re.compile(r'\bhas:\{([^{}]*)\}')
_BIS_OWN_FILE = re.compile(r'"[^"]+":"([0-9A-Za-z_.-]+\.json)"')


def bis_own_in_use(out):
    """輸出資料夾的 bis-own.js 會去讀的 bis-own/ 檔名（has:{副本:檔名}；沒有 bis-own.js 就是空集合）。"""
    f = out / 'bis-own.js'
    if not f.is_file():
        return set()
    m = _BIS_OWN_HAS.search(f.read_text(encoding='utf-8', errors='replace'))
    if not m:
        raise SystemExit('bis-own.js 找不到 has:{…}，不知道哪些本站建議配裝檔要留')
    return set(_BIS_OWN_FILE.findall(m[1]))


def bis_own_before(out):
    """組裝前：上線中的 bis-own.js 讀的檔，連內容一起記下（assemble.py 會把 bis-own/ 整個換掉）。"""
    d = out / BIS_OWN_DIR
    return {n: (d / n).read_bytes() for n in sorted(bis_own_in_use(out)) if (d / n).is_file()}


def keep_bis_own(out, previous):
    """組裝後：本站建議配裝檔（bis-own/<副本>.<hash>.json）留「這一版＋上一版」，和 bis-data 同一個做法。

    還開著舊頁的人，切副本時會照舊頁的 bis-own.js 去讀上一版的檔；那些檔換版時一起刪掉，他們就看不到推薦配裝。
    previous 是 bis_own_before() 組裝前記下的上一版；放回這一版沒有的，這兩版以外的刪掉（不會越留越多）。
    回傳 (放回的, 刪掉的)。
    """
    d = out / BIS_OWN_DIR
    current = bis_own_in_use(out)
    miss = sorted(n for n in current if not (d / n).is_file())
    if miss:
        raise SystemExit('bis-own.js 要讀的 ' + '、'.join(miss) + ' 不在輸出資料夾，組裝有問題')
    back = []
    for n, body in sorted(previous.items()):
        if not (d / n).is_file():
            (d / n).write_bytes(body)
            back.append(n)
    keep = current | set(previous)
    gone = sorted(f.name for f in d.glob('*.json') if f.name not in keep)
    for n in gone:
        (d / n).unlink()
    left = {f.name for f in d.glob('*.json')}
    if left != keep:
        raise SystemExit('bis-own 保留出錯：剩下 ' + '、'.join(sorted(left)))
    return back, gone


def git(*args):
    r = subprocess.run(['git', *args], cwd=SRC, capture_output=True, text=True, encoding='utf-8')
    if r.returncode != 0:
        raise SystemExit('讀取 git 狀態失敗：git ' + ' '.join(args) + '\n' + r.stderr.strip())
    return r.stdout


def source_state():
    commit = git('rev-parse', 'HEAD').strip()
    branch = git('rev-parse', '--abbrev-ref', 'HEAD').strip()
    # 包含未追蹤檔；.gitignore 內的（__pycache__ 等）不算。porcelain 每行開頭兩欄是狀態，不能先 strip。
    changed = [line[3:] for line in git('status', '--porcelain', '--untracked-files=all').splitlines() if line.strip()]
    return {'commit': commit, 'branch': branch, 'dirty': bool(changed), 'changed': changed}


def trailer(info):
    return 'Source: build-src@' + info['source']['commit'] + ('-dirty' if info['source']['dirty'] else '')


def assemble(out, quiet=False):
    r = subprocess.run([sys.executable, str(SRC / 'assemble.py'), str(out)], cwd=SRC,
                       capture_output=quiet, text=True, encoding='utf-8')
    if r.returncode != 0:
        if quiet:
            sys.stderr.write((r.stdout or '')[-4000:] + (r.stderr or '')[-4000:])
        raise SystemExit('assemble.py 失敗（結束碼 %d）' % r.returncode)


def build(out, release=False, quiet=False):
    out = Path(out).resolve()
    if out == SRC or SRC in out.parents:
        raise SystemExit('輸出資料夾不能在原始碼資料夾裡面：' + str(out))
    state = source_state()
    if release and state['dirty']:
        listing = '\n  '.join(state['changed'][:20])
        raise SystemExit('發布組裝需要乾淨的工作樹，以下檔案有未提交改動：\n  ' + listing)
    previous_data = bis_data_in_use(out)   # 組裝前：輸出資料夾（main）現在上線的那一版
    previous_own = bis_own_before(out)     # 同上，本站建議配裝檔（assemble.py 會整個資料夾換掉）
    assemble(out, quiet)
    retired = retire(out)
    data_gone = prune_bis_data(out, previous_data)
    own_back, own_gone = keep_bis_own(out, previous_own)
    info = {
        'format': 1,
        'source': {
            'repo': 'LaneBlossom/raid-notes',
            'commit': state['commit'],
            'branch': state['branch'],
            'dirty': state['dirty'],
            'changed_files': len(state['changed']),
        },
        'release': release,
        'built_at': datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z'),
        'builder': 'tools/build_site.py',
    }
    if retired:
        info['retired'] = retired
    info['bis_data'] = {'current': bis_data_in_use(out), 'previous': previous_data, 'deleted': data_gone}
    info['bis_own'] = {'previous': sorted(previous_own), 'kept': own_back, 'deleted': own_gone}
    (out / INFO_NAME).write_text(json.dumps(info, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    return info


def main():
    ap = argparse.ArgumentParser(description='組裝 Raid Notes 並寫入 build-info.json')
    ap.add_argument('out', help='輸出資料夾（必填，不能在原始碼資料夾裡）')
    ap.add_argument('--release', action='store_true', help='發布組裝：工作樹不乾淨就拒絕')
    a = ap.parse_args()
    info = build(a.out, release=a.release)
    print('已寫入', os.path.join(a.out, INFO_NAME))
    if info.get('retired'):
        print('已刪除停用的舊檔：' + '、'.join(info['retired']))
    d = info.get('bis_data') or {}
    if d.get('current'):
        print('BiS 資料檔：這一版 %s；上一版 %s；刪掉 %s' % (d['current'], d.get('previous') or '（沒有）', '、'.join(d.get('deleted') or []) or '（沒有）'))
    o = info.get('bis_own') or {}
    if o.get('kept') or o.get('deleted'):
        print('本站建議配裝檔：放回上一版 %d 個；刪掉更舊的 %d 個' % (len(o.get('kept') or []), len(o.get('deleted') or [])))
    if info['source']['dirty']:
        print('注意：工作樹有 %d 個未提交改動，這份輸出只能預覽，不能發布。' % info['source']['changed_files'])
    print('main 的提交訊息最後一行請加上：')
    print('  ' + trailer(info))


if __name__ == '__main__':
    main()
