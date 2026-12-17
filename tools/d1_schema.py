"""D1 資料表：以 migrations 為準，api/schema.sql 由它自動產生。

用法：
  python tools/d1_schema.py           # 比對：基礎表＋全部 migrations 的結果，和 api/schema.sql 是否一致
  python tools/d1_schema.py --write   # 重新產生 api/schema.sql

來源只有兩個：
  api/schema-baseline.sql  遷移 001 開始前的資料表（凍結，不再修改）
  api/migrations/NNN_*.sql 之後的每一次變動（正式 D1 照這個順序套用）
api/schema.sql 是「從空資料庫跑完上面全部」的結果，給本機測試和全新建庫用，不要手改。
比對用 Python 內建的 SQLite（D1 也是 SQLite），只在記憶體裡跑，不碰任何真的資料庫。
"""
import argparse, re, sqlite3, sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent
API = SRC / 'api'
BASELINE = API / 'schema-baseline.sql'
SCHEMA = API / 'schema.sql'
HEADER = ('-- 自動產生，不要手改：python tools/d1_schema.py --write\n'
          '-- 內容＝api/schema-baseline.sql 依序套用 api/migrations/{first}～{last} 的結果（正式 D1 的實際來源是 migrations）。\n'
          '-- 用途：本機測試、全新建庫。正式 D1 只套用還沒跑過的 migration，不要對正式 D1 執行這個檔。\n')


def migrations():
    files = sorted(API.glob('migrations/*.sql'))
    problems = []
    nums = []
    for f in files:
        m = re.match(r'(\d{3})_[a-z0-9_]+\.sql$', f.name)
        if not m:
            problems.append('遷移檔名要是 NNN_小寫說明.sql：' + f.name)
            continue
        nums.append(int(m.group(1)))
    if nums != list(range(1, len(nums) + 1)):
        problems.append('遷移編號要從 001 連續且不重複，目前是：' + ', '.join('%03d' % n for n in nums))
    return files, problems


def build(paths):
    db = sqlite3.connect(':memory:')
    for p in paths:
        try:
            db.executescript(Path(p).read_text(encoding='utf-8'))
        except sqlite3.Error as e:
            db.close()
            raise RuntimeError('%s 執行失敗：%s' % (Path(p).relative_to(SRC).as_posix(), e))
    return db


def objects(db):
    rows = db.execute("SELECT type, name, tbl_name, sql FROM sqlite_master "
                      "WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").fetchall()
    return [(t, n, tb, re.sub(r'\s+', ' ', s).strip()) for t, n, tb, s in rows], rows


def render(files):
    db = build([BASELINE, *files])
    _, rows = objects(db)
    db.close()
    out = [HEADER.format(first=files[0].name[:3], last=files[-1].name[:3])]
    for t, n, tb, sql in rows:
        sql = re.sub(r'^CREATE (UNIQUE )?(TABLE|INDEX|VIEW|TRIGGER) ', lambda m: m.group(0) + 'IF NOT EXISTS ', sql, count=1)
        out.append(sql.rstrip(';') + ';\n')
    return '\n'.join(out)


def check():
    """回傳問題清單；空清單代表一致。"""
    files, problems = migrations()
    if problems:
        return problems
    try:
        want, _ = objects(build([BASELINE, *files]))
    except RuntimeError as e:
        return ['基礎表＋migrations 跑不完：' + str(e)]
    try:
        have, _ = objects(build([SCHEMA]))
    except RuntimeError as e:
        return ['api/schema.sql 跑不完：' + str(e)]
    if sorted(want) == sorted(have):
        return []
    w, h = {o[:2]: o for o in want}, {o[:2]: o for o in have}
    for k in sorted(set(w) | set(h)):
        if k not in h:
            problems.append('schema.sql 少了 %s %s' % k)
        elif k not in w:
            problems.append('schema.sql 多了 %s %s（migrations 裡沒有）' % k)
        elif w[k] != h[k]:
            problems.append('schema.sql 的 %s %s 定義和 migrations 結果不同' % k)
    problems.append('修法：新增 migration 後跑 python tools/d1_schema.py --write')
    return problems


def main():
    ap = argparse.ArgumentParser(description='比對或重新產生 api/schema.sql')
    ap.add_argument('--write', action='store_true', help='重新產生 api/schema.sql')
    a = ap.parse_args()
    if a.write:
        files, problems = migrations()
        if problems:
            sys.exit('\n'.join(problems))
        SCHEMA.write_text(render(files), encoding='utf-8', newline='\n')
        print('已更新 api/schema.sql（基礎表＋%d 個 migration）' % len(files))
    problems = check()
    if problems:
        print('\n'.join(problems))
        sys.exit(1)
    print('api/schema.sql 和 migrations 一致')


if __name__ == '__main__':
    main()
