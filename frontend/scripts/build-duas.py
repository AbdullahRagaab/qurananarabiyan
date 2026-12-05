#!/usr/bin/env python3
"""Builds public/dua/duas-v2.json for the daily dua popup.

Sources (free):
- Quran duas: verses copied from public/quran/quran-uthmani.txt (Tanzil, unmodified), by surah:ayah.
- Sunnah duas: Hisn al-Muslim by Sa'id al-Qahtani, as digitised in https://github.com/asellam/HisnElMuslim
  (hisn.json, MIT licence). Text is used unmodified; only clearly self-contained duas are chosen.
Usage: python3 scripts/build-duas.py /path/to/hisn.json
"""
import json, re, sys

hisn = json.load(open(sys.argv[1], encoding='utf8'))
quran = {}
for line in open('public/quran/quran-uthmani.txt', encoding='utf8'):
    p = line.rstrip('\n').split('|', 2)
    if len(p) == 3:
        quran[(int(p[0]), int(p[1]))] = p[2]
surahs = {s['i']: s['name'] for s in json.load(open('public/quran/surahs.json', encoding='utf8'))}

def norm(s):
    return re.sub('[\u064B-\u0652\u0670\u0640]', '', s)

# ---- Quran duas (surah, first ayah, last ayah) ----
Q = [(2,127,127),(2,128,128),(2,201,201),(2,250,250),(2,286,286),(3,8,8),(3,16,16),(3,38,38),(3,147,147),
     (3,191,191),(3,193,193),(3,194,194),(7,23,23),(7,126,126),(7,151,151),(10,85,86),(11,47,47),(12,101,101),
     (14,35,35),(14,40,41),(17,24,24),(17,80,80),(18,10,10),(20,25,28),(21,83,83),(21,87,87),(23,29,29),
     (23,97,98),(23,118,118),(25,65,66),(25,74,74),(26,83,83),(27,19,19),(28,24,24),(29,30,30),(37,100,100),
     (46,15,15),(59,10,10),(66,8,8),(66,11,11),(71,28,28)]
quran_items = []
for s, a, b in Q:
    text = ' '.join(quran[(s, i)] for i in range(a, b + 1))
    ref = f'سورة {surahs[s]}، الآية {a}' if a == b else f'سورة {surahs[s]}، الآيات {a}-{b}'
    quran_items.append({'text': text, 'source': ref, 'kind': 'quran'})

# ---- Sunnah duas from Hisn al-Muslim ----
EXCL_CATS = {31,36,37,38,45,47,50,52,54,55,56,57,58,59,60,61,62,63,64,66,67,78,81,88,99,109,110,111,115,116,117,118,119,120,121,125,127,128}
STARTS = ('اللهم','رب','ربنا','أعوذ','استغفر','أستغفر','حسبي','بسم','يا حي','سبحانك','ربي','أسألك','أصبحنا','أمسينا','باسمك','إنا لله','لا إله إلا أنت سبحانك','لا إله إلا الله العظيم','أسأل الله العظيم')
COLL = [('البخاري','البخاري'),('مسلم','مسلم'),('أبو داود','أبو داود'),('الترمذي','الترمذي'),('النسائي','النسائي'),
        ('ابن ماجه','ابن ماجه'),('ابن ماجة','ابن ماجه'),('أحمد','أحمد'),('الحاكم','الحاكم'),('ابن حبان','ابن حبان'),('ابن السني','ابن السني')]
SKIP_TEXT = ('أسأل الله العظيم رب العرش','اللهم اغفر لي وارحمني وألحقني بالرفيق','أعوذ بالله من الشيطان الرجيم','اللهم بارك لنا في ثمرنا','إنا لله وإنا إليه')
sunnah_items = []
seen = set()
for ci, (cat, v) in enumerate(hisn.items()):
    if ci in EXCL_CATS:
        continue
    for a in v['Adhkar']:
        raw = a['Text'].strip()
        n = norm(raw)
        if not (20 <= len(raw) <= 420):
            continue
        if re.search(r'[\*\[\]\n]|فلان|\(ثلاث|\(بعد|\(الحديث|\.\.', raw):
            continue
        if not n.lstrip('({"« ').startswith(STARTS):
            continue
        ref_n = norm(a.get('Reference', '')).replace('التّرمذي', 'الترمذي')
        found = []
        for key, name in COLL:
            if norm(key) in ref_n and name not in found:
                found.append(name)
        if not found:
            continue
        if n.startswith(SKIP_TEXT):
            continue
        found = found[:3]
        key = n
        if key in seen:
            continue
        seen.add(key)
        item = {'text': raw, 'source': 'حصن المسلم، ' + cat.strip() + '. رواه ' + ' و'.join(found), 'kind': 'sunnah'}
        if a['Count'] and a['Count'] > 1:
            item['count'] = a['Count']
        sunnah_items.append(item)

# interleave so quran and sunnah alternate (deterministic order)
# Quran verses are not used: only real duas from the Sunnah (decision of the app owner).
items = list(sunnah_items)
for i, it in enumerate(items):
    it['id'] = i
out = {'version': 2, 'count': len(items),
       'credit': 'حصن المسلم لسعيد بن علي بن وهف القحطاني، نسخة JSON: github.com/asellam/HisnElMuslim (MIT)',
       'items': items}
import os
os.makedirs('public/dua', exist_ok=True)
json.dump(out, open('public/dua/duas-v2.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(len(quran_items), len(sunnah_items), len(items))
