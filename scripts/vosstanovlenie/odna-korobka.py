"""
Сколько стоила бы доставка, если бы расчёт заявлял одну коробку.

Подменяем габариты одного варианта на «стопку из шести» (24x30x40, 2610 г),
считаем доставку с количеством 1 — плагин создаст ровно одно место, — и
возвращаем варианту прежние значения.
"""
import json, os, urllib.request

BASE = "http://localhost:9000"

def call(method, path, body=None, token=None, key=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    if key: h["x-publishable-api-key"] = key
    req = urllib.request.Request(BASE + path, method=method,
        data=json.dumps(body).encode() if body else None, headers=h)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read() or b"{}")

KEY = os.environ["MEDUSA_PUBLISHABLE_KEY"]
t = call("POST", "/auth/user/emailpass", {
    "email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]})["token"]

# берём вариант с остатком
ps = call("GET", "/admin/products?limit=40&fields=id,title,*variants", token=t)["products"]
цель = None
for p in ps:
    for v in p.get("variants") or []:
        if v.get("weight"):
            цель = (p, v); break
    if цель: break
p, v = цель
было = {k: v.get(k) for k in ("weight", "length", "width", "height")}
print("подменяю вариант:", v.get("sku"), "было", было)

def посчитать(метка):
    regions = call("GET", "/store/regions", key=KEY)["regions"]
    region = next(r for r in regions if r["currency_code"] == "rub")
    cart = call("POST", "/store/carts", {"region_id": region["id"]}, key=KEY)["cart"]
    call("POST", f"/store/carts/{cart['id']}/line-items", {"variant_id": v["id"], "quantity": 1}, key=KEY)
    call("POST", f"/store/carts/{cart['id']}", {"email": "p@volento.com",
        "shipping_address": {"city": "Москва", "country_code": "ru"}}, key=KEY)
    opts = call("GET", f"/store/shipping-options?cart_id={cart['id']}", key=KEY)["shipping_options"]
    o = next(x for x in opts if "Пункт" in x["name"])
    c = call("POST", f"/store/apiship/{o['id']}/calculate", {"cart_id": cart["id"]}, key=KEY)
    я = next((g for g in (c.get("calculation") or {}).get("deliveryToPoint", []) if g["providerKey"] == "yataxi"), None)
    т = (я or {}).get("tariffs", [{}])[0]
    print(f"  {метка:<34} {т.get('deliveryCost')} ₽, {т.get('daysMax')} дн.")

try:
    посчитать("одна пара, как есть")
    call("POST", f"/admin/products/{p['id']}/variants/batch",
         {"update": [{"id": v["id"], "weight": 2610, "length": 40, "width": 30, "height": 24}]}, token=t)
    посчитать("коробка из шести пар")
finally:
    call("POST", f"/admin/products/{p['id']}/variants/batch",
         {"update": [{"id": v["id"], **было}]}, token=t)
    свежий = call("GET", f"/admin/products/{p['id']}?fields=*variants", token=t)["product"]
    сейчас = next(x for x in свежий["variants"] if x["id"] == v["id"])
    print("вернул:", {k: сейчас.get(k) for k in ("weight", "length", "width", "height")})