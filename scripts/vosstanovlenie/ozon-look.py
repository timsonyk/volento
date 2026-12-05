"""
Смотрит, что выгрузилось из Ozon, и считает сводку перед заведением.

Ничего не меняет. Память бережём: файл 150 МБ, а на сервере всего 2 ГБ,
поэтому разбираем один раз и держим только счётчики.
"""

import json
import re
from collections import Counter, defaultdict

ФАЙЛ = "/home/volento/ozon-raw.json"

with open(ФАЙЛ, encoding="utf-8") as f:
    сырое = json.load(f)

карточки = сырое["карточки"]
атрибуты = сырое["характеристики"]
del сырое

print("=" * 58)
print("АРТИКУЛЫ")
print("=" * 58)

# 5001-48/164 → модель 5001, размер 48, рост 164
ОБРАЗЕЦ = re.compile(r"^(.+?)-(\d+)/(\d+)$")

модели = defaultdict(list)
непонятные = []
for к in карточки:
    art = (к.get("offer_id") or "").strip()
    m = ОБРАЗЕЦ.match(art)
    if m:
        модели[m.group(1)].append((m.group(2), m.group(3)))
    else:
        непонятные.append(art)

print(f"всего позиций:        {len(карточки)}")
print(f"разобрано по образцу: {len(карточки) - len(непонятные)}")
print(f"не подошли:           {len(непонятные)}")
if непонятные:
    print("  примеры:", ", ".join(непонятные[:8]))
print(f"уникальных моделей:   {len(модели)}")

размеры = Counter(s for v in модели.values() for s, _ in v)
роста = Counter(r for v in модели.values() for _, r in v)
print(f"размеров:  {', '.join(sorted(размеры, key=lambda x: int(x)))}")
print(f"ростов:    {', '.join(sorted(роста, key=lambda x: int(x)))}")

скольков = Counter(len(v) for v in модели.values())
print("вариантов на модель:", dict(sorted(скольков.items())[:8]), "…")

print()
print("=" * 58)
print("ЦЕНЫ И ФОТО")
print("=" * 58)

сцен = [к for к in карточки if (к.get("price") or "0") not in ("", "0", "0.0000")]
цены = sorted(float(к["price"]) for к in сцен)
print(f"с ценой:   {len(сцен)} из {len(карточки)}")
if цены:
    print(f"  от {цены[0]:.0f} до {цены[-1]:.0f} руб, середина {цены[len(цены)//2]:.0f}")

сфото = [к for к in карточки if к.get("images")]
всего_фото = sum(len(к.get("images") or []) for к in карточки)
print(f"с фото:    {len(сфото)} из {len(карточки)}, снимков всего {всего_фото}")

видимость = Counter(
    "виден" if к.get("visible") else "скрыт" for к in карточки
)
print("видимость:", dict(видимость))

архив = Counter("в архиве" if к.get("archived") else "активен" for к in карточки)
print("архив:    ", dict(архив))

print()
print("=" * 58)
print("ХАРАКТЕРИСТИКИ")
print("=" * 58)

счёт = Counter()
примеры = {}
for а in атрибуты:
    for x in а.get("attributes") or []:
        aid = x.get("attribute_id")
        счёт[aid] += 1
        if aid not in примеры:
            знач = [v.get("value") for v in (x.get("values") or [])][:3]
            примеры[aid] = знач

print(f"разных характеристик: {len(счёт)}")
print("самые частые (id, сколько товаров, примеры значений):")
for aid, n in счёт.most_common(22):
    зн = ", ".join(str(v)[:28] for v in примеры.get(aid) or [])
    print(f"  {aid:>8}  {n:>6}  {зн[:60]}")

категории = Counter(
    (а.get("description_category_id"), а.get("type_id")) for а in атрибуты
)
print()
print("категории Ozon (description_category_id, type_id):")
for (c, t), n in категории.most_common(10):
    print(f"  {c} / {t}: {n}")
