# see.sh out.jpg "id,id" at cols [size] [extra]
cd /home/claude/proto; S=${5:-412x480}; W=$(( (${S%x*}+6) * $4 )); python3 shot.py /tmp/_see.png "id=$2&at=$3&size=$S&dpr=1$6" $W 600 2>&1 | grep -vE 'agent-proxy|google|If.a.host|Allowed|Use.the.Read|404'; python3 -c "
from PIL import Image; import sys
a=Image.open('/tmp/_see.png').convert('RGB'); a.save('$1',quality=86); print(a.size)"
