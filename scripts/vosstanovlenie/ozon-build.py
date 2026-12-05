"""
Превращает сырую выгрузку Ozon в каталог для заведения в Medusa.

Товар = модель с цветом (префикс артикула: 5001), вариант = размер и рост.
Ничего не заводит — только готовит /home/volento/ozon-catalog.json.

Решения, принятые Тимофеем:
  * цена только текущая, старую (зачёркнутую) не переносим;
  * заводим все модели, а размеры без остатка останутся неактивными —
    это делает сам Medusa, когда остаток нулевой.
"""

import json
import re
from collections import defaultdict

СЫРОЕ = "/home/volento/ozon-raw.json"
ВЫХОД = "/home/volento/ozon-catalog.json"

# характеристики Ozon, которые нам нужны
НАЗВАНИЕ, ОПИСАНИЕ, ЦВЕТ, РАЗМЕР_РФ = 4180, 4191, 10096, 4295
РАЗМЕР_ПРОИЗВ, ПОЛ, ГРУППА = 9533, 9163, 8292
МАТЕРИАЛ, СОСТАВ, ПОДКЛАД = 4496, 4604, 4309
СТИЛЬ, ПОКРОЙ, РИСУНОК, ЗАСТЁЖКА = 4501, 23077, 9437, 4613
КОЛЛЕКЦИЯ, СТРАНА, РОСТОВКА = 4503, 4389, 23074

ПРЕФИКС = re.compile(r"^(.+?)-\d+(?:/\d+)?$")

ТАБЛИЦА = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "h", "ц": "c", "ч": "ch", "ш": "sh", "щ": "sch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}


def латиницей(текст):
    """Адрес страницы из русского названия."""
    out = []
    for ch in (текст or "").lower():
        if ch in ТАБЛИЦА:
            out.append(ТАБЛИЦА[ch])
        elif ch.isalnum():
            out.append(ch)
        else:
            out.append("-")
    s = re.sub(r"-+", "-", "".join(out)).strip("-")
    return s or "tovar"


def знач(запись, ид):
    for x in запись.get("attributes") or []:
        if x.get("id") == ид:
            v = [str(y.get("value")).strip() for y in (x.get("values") or []) if y.get("value")]
            return ", ".join(v) if v else None
    return None


def остаток(карточка):
    s = (карточка.get("stocks") or {}).get("stocks") or []
    return max(0, sum((x.get("present") or 0) - (x.get("reserved") or 0) for x in s))


def main():
    with open(СЫРОЕ, encoding="utf-8") as f:
        сырое = json.load(f)
    карточки = {к["offer_id"]: к for к in сырое["карточки"]}
    атрибуты = сырое["характеристики"]
    del сырое

    собрано = defaultdict(lambda: {"варианты": [], "атр": None})
    for а in атрибуты:
        арт = (а.get("offer_id") or "").strip()
        м = ПРЕФИКС.match(арт)
        ключ = м.group(1) if м else арт
        узел = собрано[ключ]
        if узел["атр"] is None:
            узел["атр"] = а
        узел["варианты"].append(арт)

    каталог, адреса, брак = [], set(), []

    for ключ, узел in sorted(собрано.items()):
        а = узел["атр"]
        имя_сырое = знач(а, НАЗВАНИЕ) or а.get("name") or ключ
        # бренд в названии не нужен: он и так везде наш
        имя = re.sub(r"\s*Volento\s*", " ", имя_сырое, flags=re.I).strip()
        имя = re.sub(r"\s{2,}", " ", имя)
        цвет = (знач(а, ЦВЕТ) or "").strip()
        пол = знач(а, ПОЛ) or "Женский"
        вид = имя.split()[0] if имя else "Товар"

        адрес = латиницей(f"{имя} {цвет}")
        if адрес in адреса:
            адрес = f"{адрес}-{латиницей(ключ)}"
        адреса.add(адрес)

        варианты, размеры, роста = [], [], []
        for арт in sorted(узел["варианты"]):
            к = карточки.get(арт)
            if not к:
                брак.append((арт, "нет карточки"))
                continue
            своё = next((x for x in атрибуты if x.get("offer_id") == арт), а)
            размер = знач(своё, РАЗМЕР_РФ)
            произв = знач(своё, РАЗМЕР_ПРОИЗВ) or ""
            рост = произв.split("/")[1].strip() if "/" in произв else None
            if not размер:
                м = re.match(r"^.+?-(\d+)", арт)
                размер = м.group(1) if м else None
            if not размер:
                брак.append((арт, "нет размера"))
                continue

            цена = float(к.get("price") or 0)
            if цена <= 0:
                брак.append((арт, "нет цены"))
                continue

            варианты.append({
                "size": размер,
                "height": рост,
                "sku": арт,
                "price": int(round(цена)),
                "qty": остаток(к),
            })
            if размер not in размеры:
                размеры.append(размер)
            if рост and рост not in роста:
                роста.append(рост)

        if not варианты:
            continue

        снимки = []
        for арт in sorted(узел["варианты"]):
            for u in (карточки.get(арт) or {}).get("images") or []:
                if u not in снимки:
                    снимки.append(u)

        каталог.append({
            "handle": адрес,
            "title": f"{имя}, {цвет}" if цвет else имя,
            "description": знач(а, ОПИСАНИЕ),
            "model": знач(а, ГРУППА) or ключ,
            "code": ключ,
            "color": цвет,
            "gender": пол,
            "kind": вид,
            "images": снимки[:12],
            "sizes": sorted(размеры, key=lambda x: int(x) if x.isdigit() else 0),
            "heights": sorted(роста, key=lambda x: int(x) if x.isdigit() else 0),
            "metadata": {
                "model": знач(а, ГРУППА) or ключ,
                "article": ключ,
                "color": цвет,
                "gender": пол,
                "kind": вид,
                "fabric": знач(а, МАТЕРИАЛ),
                "composition": знач(а, СОСТАВ),
                "lining": знач(а, ПОДКЛАД),
                "style": знач(а, СТИЛЬ),
                "cut": знач(а, ПОКРОЙ),
                "pattern": знач(а, РИСУНОК),
                "fastening": знач(а, ЗАСТЁЖКА),
                "season": знач(а, КОЛЛЕКЦИЯ),
                "country": знач(а, СТРАНА),
                "height_group": знач(а, РОСТОВКА),
                "source": "ozon",
            },
            "variants": варианты,
        })

    with open(ВЫХОД, "w", encoding="utf-8") as f:
        json.dump(каталог, f, ensure_ascii=False)

    всего_в = sum(len(p["variants"]) for p in каталог)
    в_наличии = sum(1 for p in каталог for v in p["variants"] if v["qty"] > 0)
    без_фото = [p["handle"] for p in каталог if not p["images"]]
    без_опис = sum(1 for p in каталог if not p["description"])

    print(f"товаров:            {len(каталог)}")
    print(f"вариантов:          {всего_в}")
    print(f"  из них в наличии: {в_наличии}")
    print(f"снимков всего:      {sum(len(p['images']) for p in каталог)}")
    print(f"без фото:           {len(без_фото)}  {', '.join(без_фото[:5])}")
    print(f"без описания:       {без_опис}")
    print(f"отброшено позиций:  {len(брак)}")
    for арт, почему in брак[:6]:
        print(f"   {арт}: {почему}")

    from collections import Counter
    print()
    print("по полу и виду:", dict(Counter(f"{p['gender']}/{p['kind']}" for p in каталог)))
    цены = sorted(v["price"] for p in каталог for v in p["variants"])
    print(f"цены: от {цены[0]} до {цены[-1]}, середина {цены[len(цены)//2]}")
    print()
    print("примеры:")
    for p in каталог[:4]:
        print(f"   {p['handle']}")
        print(f"      {p['title']}  |  вариантов {len(p['variants'])}  |  фото {len(p['images'])}")


if __name__ == "__main__":
    main()
