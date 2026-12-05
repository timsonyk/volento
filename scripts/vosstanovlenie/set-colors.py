"""
Проставляет товарам код цвета для кружков в каталоге.

Импорт с Ozon записал название цвета, но не код, и витрина рисовала все
кружки одинаково серыми — у неё стоит заглушка #e5e5e5 на такой случай.

Названия приходят как есть от Ozon: с прописной буквы, через запятую,
с приставками «тёмно-» и «светло-». Берём первое название до запятой,
приводим к нижнему регистру, разбираем приставку.
"""

import json
import os
import re
import urllib.request
from collections import Counter

BASE = "http://localhost:9000"

ОСНОВНЫЕ = {
    "черный": "#1c1c1c",
    "черный матовый": "#141414",
    "черно-синий": "#1e2436",
    "белый": "#f6f4f0",
    "молочный": "#f1ebe1",
    "кремовый": "#efe6d5",
    "натуральный кремовый": "#ece1cf",
    "экрю": "#e5dccb",
    "бежевый": "#d6c2a6",
    "песочный": "#dac9a5",
    "льняной": "#ddd2bd",
    "капучино": "#b69b7c",
    "коричневый": "#6b4a32",
    "светло-коричневый": "#8d6a4c",
    "серо-коричневый": "#8a7a6a",
    "серый": "#9a9a9a",
    "серый графит": "#4c4c4c",
    "графит": "#4c4c4c",
    "жемчужный серый": "#cbc8c2",
    "серый меланж": "#a8a8a3",
    "зеленовато-серый": "#8d968a",
    "серо-бежевый": "#b3a795",
    "серо-синий": "#6a7a92",
    "серо-голубой светлый": "#a9bccd",
    "синий": "#2f4a7a",
    "ярко-синий": "#2b57c4",
    "голубой": "#8fb6da",
    "небесный": "#a9c9e6",
    "васильковый": "#5a7fc4",
    "джинс": "#4a688a",
    "джинсовый меланж": "#6d87a4",
    "морская волна": "#3f7f7a",
    "бордовый": "#6e2233",
    "красный": "#a83232",
    "пыльная роза": "#c49a95",
    "пудровый": "#d8b8b2",
    "мятный": "#9dc7b5",
    "оливковый": "#6f7047",
    "фисташковый": "#b3c185",
    "хаки": "#7a7551",
    "мандариновый": "#d98436",
    "желто-оранжевый": "#e0a03f",
    "оранжевый": "#d4762e",
    "желтый": "#dfc04a",
}


def подвинуть(hex_цвет, доля):
    """Темнее при доле < 1, светлее при > 1."""
    r, g, b = (int(hex_цвет[i : i + 2], 16) for i in (1, 3, 5))
    if доля < 1:
        r, g, b = (int(c * доля) for c in (r, g, b))
    else:
        r, g, b = (int(c + (255 - c) * (доля - 1)) for c in (r, g, b))
    return "#%02x%02x%02x" % (max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b)))


def код(название):
    if not название:
        return None
    # берём первое название до запятой и чистим
    имя = название.split(",")[0].strip().lower().replace("ё", "е")
    имя = re.sub(r"\s+", " ", имя)

    if имя in ОСНОВНЫЕ:
        return ОСНОВНЫЕ[имя]

    # «меланж» на конце — тот же цвет, чуть светлее
    if имя.endswith(" меланж"):
        основа = код(имя[: -len(" меланж")])
        return подвинуть(основа, 1.12) if основа else None

    for приставка, доля in (("темно-", 0.62), ("светло-", 1.35)):
        if имя.startswith(приставка):
            основа = код(имя[len(приставка) :])
            if основа:
                return подвинуть(основа, доля)

    return None


def call(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body else None, headers=h)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def main():
    t = call("POST", "/auth/user/emailpass", {
        "email": os.environ["ADMIN_EMAIL"],
        "password": os.environ["ADMIN_PASSWORD"],
    })["token"]

    ps = call("GET", "/admin/products?limit=500&fields=id,handle,metadata", token=t)["products"]

    поставлено, пропущено, неузнанные = 0, 0, Counter()
    for p in ps:
        m = p.get("metadata") or {}
        цвет = (m.get("color") or "").strip()
        if not цвет:
            пропущено += 1
            continue
        h = код(цвет)
        if not h:
            неузнанные[цвет] += 1
            пропущено += 1
            continue
        if m.get("color_hex") == h:
            continue
        call("POST", f"/admin/products/{p['id']}", {"metadata": {**m, "color_hex": h}}, token=t)
        поставлено += 1
        if поставлено % 50 == 0:
            print(f"  {поставлено}...", flush=True)

    print(f"проставлено: {поставлено}, пропущено: {пропущено}")
    if неузнанные:
        print("не узнал цвета:")
        for c, n in неузнанные.most_common(20):
            print(f"   {n:>3}  {c}")


if __name__ == "__main__":
    main()
