# mk.sh [ids…] : settings, then cut (two at a time); all pictures when no ids are given
cd /home/claude/photo && python3 conf.py >/dev/null && python3 - "$@" <<'PY'
import json, subprocess, sys
ids = sys.argv[1:] or list(json.load(open('conf.json')))
ps = [subprocess.Popen(['python3', 'make.py', __import__('os').environ.get('LOOK','look'), 'conf.json', *x], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for x in (ids[::2], ids[1::2]) if x]
print(''.join(p.communicate()[0] for p in ps).replace('np.float64', ''))
PY
