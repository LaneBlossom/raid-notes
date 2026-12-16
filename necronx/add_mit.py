from pathlib import Path

PLAN = {}
# ----
if __name__ == '__main__':
    p = Path(__file__).resolve().parent
    (p / 'data.js').write_bytes((p / 'data.before-mit.js').read_bytes())
