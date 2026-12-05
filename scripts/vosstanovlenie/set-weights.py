"""
Проставляет вариантам вес и габариты из выгрузки Ozon.

Зачем: без них плагин доставки подставлял свой запас — 20 г и коробку
10x10x10, — и расчёт получался выдуманным. ApiShip ждёт вес в граммах,
габариты в сантиметрах; Ozon отдаёт граммы и миллиметры.

Соответствие по артикулу: SKU варианта в Medusa — это offer_id Ozon.

Запуск:
    python3 set-weights.py            — только показать, что будет
    python3 set-weights.py --apply    — записать
"""

import json
import os
import sys
import urllib.error
import urllib.request

BASE = "http://localhost:9000"
СЫРОЕ = "/home/volento/ozon-raw.json"
ПИСАТЬ = "--apply" in sys.argv
ТОЛЬКО = None
if "--one" in sys.argv:
    ТОЛЬКО = sys.argv[sys.argv.index("--one") + 1]


def call(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body else None, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        print(f"   ОШИБКА {e.code} {method} {path}: {e.read().decode('utf-8','replace')[:250]}")
        raise


def см(мм):
    """Миллиметры Ozon в сантиметры ApiShip, не меньше одного."""
    return max(1, round((мм or 0) / 10))


def main():
    with open(СЫРОЕ, encoding="utf-8") as f:
        сырое = json.load(f)
    размеры = {
        (a.get("offer_id") or "").strip(): {
            "weight": a.get("weight") or None,
            "length": см(a.get("depth")),
            "width": см(a.get("width")),
            "height": см(a.get("height")),
        }
        for a in сырое["характеристики"]
    }
    del сырое
    print("габаритов в выгрузке:", len(размеры))

    t = call("POST", "/auth/user/emailpass", {
        "email": os.environ["ADMIN_EMAIL"],
        "password": os.environ["ADMIN_PASSWORD"],
    })["token"]

    товары = call(
        "GET",
        "/admin/products?limit=500&fields=id,handle,*variants",
        token=t,
    )["products"]
    if ТОЛЬКО:
        товары = [p for p in товары if p["handle"] == ТОЛЬКО]

    всего, без_данных, тронуто = 0, 0, 0
    for p in товары:
        правки = []
        for v in p.get("variants") or []:
            всего += 1
            г = размеры.get((v.get("sku") or "").strip())
            if not г or not г["weight"]:
                без_данных += 1
                continue
            если_уже = (
                v.get("weight") == г["weight"]
                and v.get("length") == г["length"]
                and v.get("width") == г["width"]
                and v.get("height") == г["height"]
            )
            if если_уже:
                continue
            правки.append({"id": v["id"], **г})

        if not правки:
            continue
        тронуто += len(правки)
        if ПИСАТЬ:
            call("POST", f"/admin/products/{p['id']}/variants/batch",
                 {"update": правки}, token=t)
            if тронуто % 2000 < len(правки):
                print(f"   обновлено {тронуто}...", flush=True)

    print(f"вариантов всего: {всего}")
    print(f"без веса в выгрузке: {без_данных}")
    print(f"{'обновлено' if ПИСАТЬ else 'будет обновлено'}: {тронуто}")

    if ТОЛЬКО and товары:
        свежий = call("GET", f"/admin/products/{товары[0]['id']}?fields=*variants", token=t)["product"]
        v = (свежий.get("variants") or [])[0]
        print("проверка первого варианта:", json.dumps(
            {k: v.get(k) for k in ("sku", "weight", "length", "width", "height")},
            ensure_ascii=False))


if __name__ == "__main__":
    main()
