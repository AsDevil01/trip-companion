# cards.sh : link pictures for every place (→ /tmp/to) and three overview sheets
cd /home/claude/proto && npx esbuild prev.ts --bundle --outfile=prev.js --log-level=warning --alias:@=/home/claude/trip-companion/src && rm -rf /tmp/to && python3 prev.py /tmp/to "$@" 2>&1 | grep -v agent-proxy | grep -E "ERR|rror"; ls /tmp/to | wc -l; python3 - <<'PY'
import os
from PIL import Image
fs=sorted(os.listdir('/tmp/to')); W,H=400,210
for k in range(0,len(fs),35):
    g=fs[k:k+35]; im=Image.new('RGB',(W*5+16,(H+4)*((len(g)+4)//5)),(120,120,120))
    for i,f in enumerate(g): im.paste(Image.open('/tmp/to/'+f).resize((W,H),Image.LANCZOS),((i%5)*(W+4),(i//5)*(H+4)))
    im.save(f'/tmp/to{k//35}.jpg',quality=85)
PY
