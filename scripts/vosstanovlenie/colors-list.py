"""Какие цвета есть в каталоге и сколько у скольких товаров."""
import json, os, urllib.request
from collections import Counter

BASE = "http://localhost:9000"

def call(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, method=method,
        data=json.dumps(body).encode() if body else None, headers=h)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())

t = call("POST", "/auth/user/emailpass", {
    "email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]})["token"]

ps = call("GET", "/admin/products?limit=500&fields=handle,metadata", token=t)["products"]
цвета = Counter()
безцвета = 0
for p in ps:
    m = p.get("metadata") or {}
    c = (m.get("color") or "").strip()
    if c:
        цвета[c] += 1
    else:
        безцвета += 1
    if m.get("color_hex"):
        цвета["__есть_hex__"] += 1

print("товаров:", len(ps), "| без цвета:", безцвета)
print("разных цветов:", len([k for k in цвета if not k.startswith('__')]))
print()
for c, n in цвета.most_common(60):
    if not c.startswith("__"):
        print(f"{n:>4}  {c}")