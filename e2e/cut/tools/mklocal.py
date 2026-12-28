import os, io, subprocess, unicodedata, json
from fontTools.ttLib import TTFont
from fontTools import subset
APP='/home/claude/trip-companion'
OUT=f'{APP}/assets/fonts'; LOC=f'{OUT}/local'
os.makedirs(LOC,exist_ok=True)
# ---- Latin, cut down -------------------------------------------------------
LAT=list(range(0x20,0x7f))+list(range(0xa0,0x180))+[0x2013,0x2014,0x2018,0x2019,0x201c,0x201d,0x2022,0x2026,0x20b9,0x20ac,0x2212,0x2032,0x2033]+list(range(0x1EA0,0x1EFA))
import uharfbuzz as hb
from fontTools.pens.recordingPen import DecomposingRecordingPen
def raw(path):
    f=TTFont(path); f.flavor=None; b=io.BytesIO(); f.save(b); return f,b.getvalue()
def shaped(path,names):
    """Every glyph the text engine passes through while it joins these names, not just the ones it ends on."""
    f,data=raw(path); font=hb.Font(hb.Face(data)); got=set()
    for n in names:
        buf=hb.Buffer(); buf.add_str(n); buf.guess_segment_properties()
        def note(_msg):
            # Before the first step the buffer still holds letters, not glyph numbers.
            if buf.content_type==hb.BufferContentType.GLYPHS: got.update(g.codepoint for g in buf.glyph_infos)
            return True
        buf.set_message_func(note)
        hb.shape(font,buf); got|={g.codepoint for g in buf.glyph_infos}
    return got
def look(path,names):
    """What each name looks like: outlines and positions."""
    f,data=raw(path); font=hb.Font(hb.Face(data)); gs=f.getGlyphSet(); order=f.getGlyphOrder(); out=[]
    for n in names:
        buf=hb.Buffer(); buf.add_str(n); buf.guess_segment_properties(); hb.shape(font,buf); row=[]
        for g,p in zip(buf.glyph_infos,buf.glyph_positions):
            pen=DecomposingRecordingPen(gs); gs[order[g.codepoint]].draw(pen); row.append((str(pen.value),p.x_advance,p.x_offset,p.y_offset))
        out.append(row)
    return out
def cut(src,dst,uni,flavor='woff2',feats=('kern','liga','tnum','case'),gids=None):
    o=subset.Options(); o.flavor=flavor; o.layout_features=list(feats) if feats!='*' else ['*']; o.hinting=False; o.desubroutinize=True
    o.name_IDs=[1,2,4,6,13,14]; o.notdef_outline=True; o.drop_tables+=['STAT','DSIG','meta']
    f=subset.load_font(src,o); s=subset.Subsetter(o)
    # Say outright which glyphs are plain letters. If nothing is said the table is dropped, and the
    # text engine then guesses from Unicode and stops joining vowel signs in some scripts.
    if 'GDEF' in f and f['GDEF'].table.GlyphClassDef:
        cd=f['GDEF'].table.GlyphClassDef.classDefs
        for g in f.getGlyphOrder(): cd.setdefault(g,1)
    if gids is not None: o.layout_closure=False
    s.populate(unicodes=uni,gids=list(gids or [])); s.subset(f); subset.save_font(f,dst,o); f.close()
    return os.path.getsize(dst)
# ---- names in their own scripts --------------------------------------------
NAMES={
 'bengaluru':'ಬೆಂಗಳೂರು','mumbai':'मुंबई','delhi':'दिल्ली','hyderabad':'హైదరాబాద్','chennai':'சென்னை','pune':'पुणे','kolkata':'কলকাতা','ahmedabad':'અમદાવાદ','kochi':'കൊച്ചി','jaipur':'जयपुर',
 'coorg':'ಕೊಡಗು','chikmagalur':'ಚಿಕ್ಕಮಗಳೂರು','wayanad':'വയനാട്','ooty':'ஊட்டி','kodaikanal':'கொடைக்கானல்','munnar':'മൂന്നാർ','yercaud':'ஏற்காடு','araku valley':'అరకు లోయ',
 'gokarna':'ಗೋಕರ್ಣ','pondicherry':'பாண்டிச்சேரி','varkala':'വർക്കല','goa':'गोंय','alibaug':'अलिबाग','puri':'ପୁରୀ','andaman':'अंडमान','alleppey':'ആലപ്പുഴ',
 'hampi':'ಹಂಪೆ','mysuru':'ಮೈಸೂರು','mahabalipuram':'மாமல்லபுரம்','udaipur':'उदयपुर','agra':'आगरा','varanasi':'वाराणसी','jaisalmer':'जैसलमेर','jodhpur':'जोधपुर',
 'lonavala':'लोणावळा','mahabaleshwar':'महाबळेश्वर','igatpuri':'इगतपुरी','rishikesh':'ऋषिकेश','mussoorie':'मसूरी','shimla':'शिमला','manali':'मनाली','nainital':'नैनीताल',
 'ladakh':'ལ་དྭགས','gangtok':'गान्तोक','darjeeling':'दार्जीलिङ','shantiniketan':'শান্তিনিকেতন','kashmir':'کشمیر','amritsar':'ਅੰਮ੍ਰਿਤਸਰ','kutch':'કચ્છ','kanyakumari':'கன்னியாகுமரி',
 'bali':'ᬩᬮᬶ','phuket':'ภูเก็ต','bangkok':'กรุงเทพ','singapore':'சிங்கப்பூர்','dubai':'دبي','sri lanka':'ශ්‍රී ලංකා','maldives':'ދިވެހިރާއްޖެ','kathmandu and pokhara':'काठमाडौं','bhutan':'འབྲུག་ཡུལ',
 'madurai':'மதுரை','rameswaram':'இராமேசுவரம்','tirupati':'తిరుపతి','vizag':'విశాఖపట్నం','konark':'କୋଣାର୍କ','ayodhya':'अयोध्या','mathura':'मथुरा','ujjain':'उज्जैन','lucknow':'लखनऊ','khajuraho':'खजुराहो','gwalior':'ग्वालियर','ellora':'वेरूळ','haridwar':'हरिद्वार','dharamshala':'धर्मशाला','spiti':'स्पीति',
 'vietnam':'Việt Nam','almaty':'Алматы','japan':'日本','egypt':'مصر','turkey':'Türkiye',
}
SCRIPTS=[ # name, range, source, weight
 ('kannada',(0x0C80,0x0CFF),'anek-kannada/files/anek-kannada-kannada-700-normal'),('devanagari',(0x0900,0x097F),'anek-devanagari/files/anek-devanagari-devanagari-700-normal'),
 ('malayalam',(0x0D00,0x0D7F),'anek-malayalam/files/anek-malayalam-malayalam-700-normal'),('tamil',(0x0B80,0x0BFF),'anek-tamil/files/anek-tamil-tamil-700-normal'),
 ('telugu',(0x0C00,0x0C7F),'anek-telugu/files/anek-telugu-telugu-700-normal'),('bangla',(0x0980,0x09FF),'anek-bangla/files/anek-bangla-bengali-700-normal'),
 ('gujarati',(0x0A80,0x0AFF),'anek-gujarati/files/anek-gujarati-gujarati-700-normal'),('odia',(0x0B00,0x0B7F),'anek-odia/files/anek-odia-oriya-700-normal'),
 ('gurmukhi',(0x0A00,0x0A7F),'anek-gurmukhi/files/anek-gurmukhi-gurmukhi-700-normal'),('thai',(0x0E00,0x0E7F),'noto-sans-thai/files/noto-sans-thai-thai-700-normal'),
 ('sinhala',(0x0D80,0x0DFF),'noto-sans-sinhala/files/noto-sans-sinhala-sinhala-700-normal'),('thaana',(0x0780,0x07BF),'noto-sans-thaana/files/noto-sans-thaana-thaana-700-normal'),
 ('tibetan',(0x0F00,0x0FFF),'noto-serif-tibetan/files/noto-serif-tibetan-tibetan-700-normal'),('arabic',(0x0600,0x06FF),'noto-kufi-arabic/files/noto-kufi-arabic-arabic-700-normal'),
 ('balinese',(0x1B00,0x1B7F),'noto-serif-balinese/files/noto-serif-balinese-balinese-400-normal'),('cyrillic',(0x0400,0x04FF),'noto-sans/files/noto-sans-cyrillic-800-normal'),
 ('japanese',(0x3000,0x9FFF),None),
]
base='node_modules/@fontsource/'
css=[]; total=0; bad=[]
import glob
for name,(a,b),src in SCRIPTS:
    chars={c for n in NAMES.values() for c in n if a<=ord(c)<=b}
    if not chars: print('no use',name); continue
    if src is None:
        for f in sorted(glob.glob(base+'noto-sans-jp/files/*-800-normal.woff2')):
            cm=TTFont(f).getBestCmap()
            if all(ord(c) in cm for c in chars): src=f[len(base):-6]; break
        if src is None:
            # The two letters may sit in different slices of the family.
            print('jp letters split across files'); 
            parts={c:next((f for f in sorted(glob.glob(base+'noto-sans-jp/files/*-800-normal.woff2')) if ord(c) in TTFont(f).getBestCmap()),None) for c in chars}
            print(parts); continue
    p=base+src+'.woff2'
    if not os.path.exists(p): print('MISSING',p, glob.glob(base+src.split('/files/')[0]+'/files/*normal.woff2')[:6]); continue
    cm=TTFont(p).getBestCmap()
    miss=[c for c in chars if ord(c) not in cm]
    if miss: bad.append((name,miss))
    uni=[ord(c) for c in chars]+[0x200c,0x200d,0x25cc,0x20]
    mine=[x for x in NAMES.values() if any(a<=ord(c)<=b for c in x)]
    n=cut(p,f'{LOC}/{name}.woff2',uni,feats='*',gids=shaped(p,mine)); total+=n
    ok=[x==y for x,y in zip(look(p,mine),look(f'{LOC}/{name}.woff2',mine))]
    css.append((name,f'U+{a:04X}-{b:04X}',n)); print(name,len(chars),n,'all names match the full font' if all(ok) else ('DIFFERENT: '+' '.join(m for m,k in zip(mine,ok) if not k)))
print('local total',total,'missing',bad)
json.dump({'names':NAMES,'scripts':css},open('names.json','w'),ensure_ascii=False,indent=1)
