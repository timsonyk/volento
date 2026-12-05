"""Что видно в админке: статусы и каналы продаж."""
import json, os, urllib.request
from collections import Counter

BASE = "http://localhost:9000"

def call(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body else None, headers=h)
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read())

t = call("POST", "/auth/user/emailpass", {
    "email": os.environ["ADMIN_EMAIL"],
    "password": os.environ["ADMIN_PASSWORD"],
})["token"]

ps = call("GET", "/admin/products?limit=500&fields=handle,status,*sales_channels", token=t)["products"]
print("товаров в админке:", len(ps))
print("по статусу:", dict(Counter(p["status"] for p in ps)))
print("каналов у товара:", dict(Counter(len(p.get("sales_channels") or []) for p in ps)))
print("каналы:", dict(Counter(sc["name"] for p in ps for sc in (p.get("sales_channels") or []))))

нов = [p for p in ps if p["handle"].startswith("bryuki-klassicheskie-sero")]
if нов:
    print()
    print("пример нового товара:", json.dumps(нов[0], ensure_ascii=False)[:300])

ск = call("GET", "/admin/sales-channels?limit=10", token=t)["sales_channels"]
print()
print("все каналы продаж:", [(s["name"], s["id"]) for s in ск])

ключи = call("GET", "/admin/api-keys?limit=10&fields=id,title,type,*sales_channels", token=t)["api_keys"]
for k in ключи:
    if k.get("type") == "publishable":
        print("ключ витрины:", k["title"], "-> каналы:",
              [s["name"] for s in (k.get("sales_channels") or [])])