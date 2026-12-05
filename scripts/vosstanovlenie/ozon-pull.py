"""
Выгружает каталог из кабинета Ozon: список позиций, карточки и характеристики.

Кладёт сырые данные в /home/volento/ozon-raw.json. Ничего не заводит в базу —
это только сбор, разбор и заведение будут отдельно.

Запуск на сервере:
    sudo bash -c 'set -a; . /root/.volento-secrets; set +a; python3 ozon-pull.py'
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request

БАЗА = "https://api-seller.ozon.ru"
ФАЙЛ = "/home/volento/ozon-raw.json"
ПОРЦИЯ = 1000
ПАУЗА = 0.35  # между запросами, чтобы не упереться в лимиты

ЗАГОЛОВКИ = {
    "Client-Id": os.environ["OZON_CLIENT_ID"],
    "Api-Key": os.environ["OZON_API_KEY"],
    "Content-Type": "application/json",
}


def запрос(путь, тело, попыток=4):
    """POST с повтором: Ozon изредка отвечает 429 и 5xx."""
    данные = json.dumps(тело).encode()
    for попытка in range(попыток):
        req = urllib.request.Request(БАЗА + путь, data=данные, headers=ЗАГОЛОВКИ)
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            тект = e.read().decode("utf-8", "replace")[:300]
            if e.code in (429, 500, 502, 503, 504) and попытка < попыток - 1:
                пауза = 3 * (попытка + 1)
                print(f"    {e.code}, жду {пауза} с", flush=True)
                time.sleep(пауза)
                continue
            raise SystemExit(f"ОШИБКА {путь}: {e.code} {тект}")
        except Exception as e:
            if попытка < попыток - 1:
                time.sleep(3)
                continue
            raise SystemExit(f"ОШИБКА {путь}: {e}")


def весь_список():
    """Все позиции кабинета: постранично по курсору last_id."""
    позиции, курсор = [], ""
    while True:
        тело = {"filter": {"visibility": "ALL"}, "limit": ПОРЦИЯ}
        if курсор:
            тело["last_id"] = курсор
        r = запрос("/v3/product/list", тело).get("result") or {}
        пачка = r.get("items") or []
        позиции.extend(пачка)
        курсор = r.get("last_id") or ""
        print(f"  список: {len(позиции)} из {r.get('total', '?')}", flush=True)
        if not пачка or not курсор or len(пачка) < ПОРЦИЯ:
            break
        time.sleep(ПАУЗА)
    return позиции


def карточки(ids):
    """Названия, фото, цены. Спрашиваем пачками по 1000 product_id."""
    собрано = []
    for i in range(0, len(ids), ПОРЦИЯ):
        кусок = ids[i : i + ПОРЦИЯ]
        r = запрос("/v3/product/info/list", {"product_id": кусок})
        пачка = (r.get("result") or {}).get("items") or r.get("items") or []
        собрано.extend(пачка)
        print(f"  карточки: {len(собрано)} из {len(ids)}", flush=True)
        time.sleep(ПАУЗА)
    return собрано


def характеристики():
    """Размер, рост, цвет и прочее — отдельным методом, по курсору."""
    собрано, курсор = [], ""
    while True:
        тело = {
            "filter": {"visibility": "ALL"},
            "limit": ПОРЦИЯ,
            "sort_dir": "ASC",
        }
        if курсор:
            тело["last_id"] = курсор
        r = запрос("/v4/product/info/attributes", тело)
        пачка = r.get("result") or []
        собрано.extend(пачка)
        курсор = r.get("last_id") or ""
        print(f"  характеристики: {len(собрано)}", flush=True)
        if not пачка or not курсор or len(пачка) < ПОРЦИЯ:
            break
        time.sleep(ПАУЗА)
    return собрано


def main():
    начало = time.time()

    print("1/3  Список позиций", flush=True)
    позиции = весь_список()

    ids = [p["product_id"] for p in позиции if p.get("product_id")]
    print(f"\n2/3  Карточки ({len(ids)} шт.)", flush=True)
    инфо = карточки(ids)

    print("\n3/3  Характеристики", flush=True)
    атрибуты = характеристики()

    сырое = {
        "собрано": time.strftime("%Y-%m-%d %H:%M:%S"),
        "позиции": позиции,
        "карточки": инфо,
        "характеристики": атрибуты,
    }
    with open(ФАЙЛ, "w", encoding="utf-8") as f:
        json.dump(сырое, f, ensure_ascii=False)

    размер = os.path.getsize(ФАЙЛ) / 1024 / 1024
    print(
        f"\nГотово за {int(time.time() - начало)} с. "
        f"Позиций {len(позиции)}, карточек {len(инфо)}, "
        f"характеристик {len(атрибуты)}. Файл {размер:.1f} МБ",
        flush=True,
    )


if __name__ == "__main__":
    main()
