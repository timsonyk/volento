"""
Убирает тестовые товары, заведённые до импорта с Ozon.

Узнаём их по метаданным: у настоящих стоит source=ozon. Служебную
запись с настройками сайта (home-banner) не трогаем.

Без --delete только показывает список.
"""
import json, os, sys, urllib.request

BASE = "http://localhost:9000"
УДАЛЯТЬ = "--delete" in sys.argv

def call(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, method=method,
        data=json.dumps(body).encode() if body else None, headers=h)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read() or b"{}")

t = call("POST", "/auth/user/emailpass", {
    "email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]})["token"]

ps = call("GET", "/admin/products?limit=500&fields=id,handle,title,metadata", token=t)["products"]

лишние = []
for p in ps:
    m = p.get("metadata") or {}
    if p["handle"] == "home-banner":
        continue
    if m.get("source") != "ozon":
        лишние.append(p)

print(f"всего товаров: {len(ps)}")
print(f"не из Ozon (кандидаты на удаление): {len(лишние)}")
for p in лишние:
    print(f"   {p['handle']:<38} {p.get('title')}")

if not УДАЛЯТЬ:
    print("\nэто только список. Для удаления запустить с --delete")
    raise SystemExit

for p in лишние:
    call("DELETE", f"/admin/products/{p['id']}", token=t)
    print("удалён:", p["handle"])

осталось = call("GET", "/admin/products?limit=1&fields=id", token=t)
print("\nтоваров осталось:", осталось.get("count"))