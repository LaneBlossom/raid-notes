"""組裝網站並記下來源版本。

用法：
  python tools/build_site.py <輸出資料夾>            # 預覽／檢查用；工作樹有未提交改動也會組，但會記在 build-info.json
  python tools/build_site.py <輸出資料夾> --release  # 發布用；工作樹不乾淨就拒絕組裝

組裝本身仍由 assemble.py 負責；這支只在組裝前後做兩件事：
  1. 讀 build-src 的 git 狀態（commit、分支、是否有未提交改動）。
  2. 組裝成功後在輸出資料夾寫 build-info.json，並印出 main 提交訊息要帶的來源行。
"""
import argparse, datetime, json, os, subprocess, sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent
INFO_NAME = 'build-info.json'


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


def build(out, release=False, quiet=False):
    out = Path(out).resolve()
    if out == SRC or SRC in out.parents:
        raise SystemExit('輸出資料夾不能在原始碼資料夾裡面：' + str(out))
    state = source_state()
    if release and state['dirty']:
        listing = '\n  '.join(state['changed'][:20])
        raise SystemExit('發布組裝需要乾淨的工作樹，以下檔案有未提交改動：\n  ' + listing)
    r = subprocess.run([sys.executable, str(SRC / 'assemble.py'), str(out)], cwd=SRC,
                       capture_output=quiet, text=True, encoding='utf-8')
    if r.returncode != 0:
        if quiet:
            sys.stderr.write((r.stdout or '')[-4000:] + (r.stderr or '')[-4000:])
        raise SystemExit('assemble.py 失敗（結束碼 %d）' % r.returncode)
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
    (out / INFO_NAME).write_text(json.dumps(info, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    return info


def main():
    ap = argparse.ArgumentParser(description='組裝 Raid Notes 並寫入 build-info.json')
    ap.add_argument('out', help='輸出資料夾（必填，不能在原始碼資料夾裡）')
    ap.add_argument('--release', action='store_true', help='發布組裝：工作樹不乾淨就拒絕')
    a = ap.parse_args()
    info = build(a.out, release=a.release)
    print('已寫入', os.path.join(a.out, INFO_NAME))
    if info['source']['dirty']:
        print('注意：工作樹有 %d 個未提交改動，這份輸出只能預覽，不能發布。' % info['source']['changed_files'])
    print('main 的提交訊息最後一行請加上：')
    print('  ' + trailer(info))


if __name__ == '__main__':
    main()
