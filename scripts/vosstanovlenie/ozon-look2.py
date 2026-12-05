"""
Сводка по выгрузке Ozon — с поправкой на настоящую структуру ответа.

Характеристики лежат под ключом id (не attribute_id), фото приходят
списком ссылок, видимость — в visibility_details.
"""

import json
import os
import re
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict

ФАЙЛ = "/home/volento/ozon-raw.json"
БАЗА = "https://api-seller.ozon.ru"
ЗАГОЛОВКИ = {
    "Client-Id": os.environ["OZON_CLIENT_ID"],
    "Api-Key": os.environ["OZON_API_KEY"],
    "Content-Type": "application/json",
}

with open(ФАЙЛ, encoding="utf-8") as f:
    сырое = json.load(f)
карточки = сырое["карточки"]
атрибуты = сырое["характеристики"]
del сырое

print("=" * 60)
print("АРТИКУЛЫ И МОДЕЛИ")
print("=" * 60)

С_РОСТОМ = re.compile(r"^(.+?)-(\d+)/(\d+)$")
БЕЗ_РОСТА = re.compile(r"^(.+?)-(\d+)$")

модели = defaultdict(list)
без_роста = defaultdict(list)
чужие = []
for к in карточки:
    art = (к.get("offer_id") or "").strip()
    if m := С_РОСТОМ.match(art):
        модели[m.group(1)].append((int(m.group(2)), int(m.group(3))))
    elif m := БЕЗ_РОСТА.match(art):
        без_роста[m.group(1)].append(int(m.group(2)))
    else:
        чужие.append(art)

print(f"позиций всего:              {len(карточки)}")
print(f"  модель-размер/рост:       {sum(len(v) for v in модели.values())}  ({len(модели)} моделей)")
print(f"  модель-размер, без роста: {sum(len(v) for v in без_роста.values())}  ({len(без_роста)} моделей)")
print(f"  не разобрано:             {len(чужие)}")
if чужие:
    print("    ", ", ".join(чужие[:6]))
print(f"всего моделей:              {len(модели) + len(без_роста)}")

пары = Counter()
for v in модели.values():
    for р, рост in v:
        пары[рост] += 1
print("\nчто стоит после дроби (это рост), и сколько раз:")
for рост, n in sorted(пары.items()):
    print(f"   {рост}: {n}")

print("\nразмеры:", ", ".join(str(s) for s in sorted({s for v in модели.values() for s, _ in v})))
if без_роста:
    print("размеры у моделей без роста:", ", ".join(str(s) for s in sorted({s for v in без_роста.values() for s in v})))

размах = Counter(len(v) for v in модели.values())
print("\nсколько вариантов у модели:")
for k, n in sorted(размах.items()):
    print(f"   {k} вариантов — {n} моделей")

print()
print("=" * 60)
print("ЦЕНЫ, ФОТО, ВИДИМОСТЬ")
print("=" * 60)

цены = sorted(float(к["price"]) for к in карточки if (к.get("price") or "0") not in ("", "0", "0.0000"))
print(f"с ценой: {len(цены)} из {len(карточки)}")
if цены:
    print(f"   от {цены[0]:.0f} до {цены[-1]:.0f} руб, середина {цены[len(цены)//2]:.0f}")

скидки = [к for к in карточки if float(к.get("old_price") or 0) > float(к.get("price") or 0)]
print(f"со старой ценой (зачёркнутой): {len(скидки)}")

фото = [len(к.get("images") or []) for к in карточки]
print(f"с фото: {sum(1 for n in фото if n)} из {len(карточки)}, снимков {sum(фото)}, в среднем {sum(фото)/len(фото):.1f}")
без = [к.get("offer_id") for к in карточки if not к.get("images")]
if без:
    print("   без фото:", ", ".join(без[:10]))

архив = Counter("в архиве" if к.get("is_archived") else "активен" for к in карточки)
print("архив:", dict(архив))

вид = Counter()
for к in карточки:
    vd = к.get("visibility_details") or {}
    vd = {k: v for k, v in vd.items() if v is True}
    вид[", ".join(sorted(vd)) or "нет отметок"] += 1
print("видимость на Ozon:", dict(вид.most_common(5)))

print()
print("=" * 60)
print("ХАРАКТЕРИСТИКИ")
print("=" * 60)

счёт = Counter()
примеры = defaultdict(Counter)
for а in атрибуты:
    for x in а.get("attributes") or []:
        aid = x.get("id")
        if aid is None:
            continue
        счёт[aid] += 1
        for v in (x.get("values") or [])[:1]:
            примеры[aid][str(v.get("value"))[:34]] += 1

# имена характеристик спросим у Ozon по категориям, которые реально есть
пары_кат = Counter((а.get("description_category_id"), а.get("type_id")) for а in атрибуты)
имена = {}
for (dc, tp), _ in пары_кат.most_common(6):
    тело = {"description_category_id": dc, "type_id": tp, "language": "RU"}
    req = urllib.request.Request(
        БАЗА + "/v1/description-category/attribute",
        data=json.dumps(тело).encode(),
        headers=ЗАГОЛОВКИ,
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            for a in json.loads(r.read()).get("result") or []:
                имена.setdefault(a.get("id"), a.get("name"))
    except urllib.error.HTTPError as e:
        print(f"  (имена характеристик недоступны: {e.code} — нет роли Description Category)")
        break
    time.sleep(0.3)

print(f"разных характеристик: {len(счёт)}")
print(f"{'id':>8}  {'товаров':>7}  {'название':<26} частые значения")
for aid, n in счёт.most_common(26):
    зн = ", ".join(f"{v}" for v, _ in примеры[aid].most_common(3))
    print(f"{aid:>8}  {n:>7}  {(имена.get(aid) or '?'):<26} {зн[:46]}")

print()
print("категории Ozon:")
for (dc, tp), n in пары_кат.most_common(8):
    print(f"   {dc} / {tp}: {n} позиций")
