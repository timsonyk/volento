import json,os,urllib.request,subprocess
H={"Client-Id":os.environ["OZON_CLIENT_ID"],"Api-Key":os.environ["OZON_API_KEY"],"Content-Type":"application/json"}
def ozon(p,b):
    r=urllib.request.Request("https://api-seller.ozon.ru"+p,data=json.dumps(b).encode(),headers=H); return json.load(urllib.request.urlopen(r,timeout=120))
db=open("/home/volento/volento/apps/backend/.env").read().split("DATABASE_URL=")[1].split("\n")[0]
rows=subprocess.run(["psql",db,"-At","-F","\t","-c","select p.id,p.handle,array_to_string(array_agg(v.sku),',') from product p join product_variant v on v.product_id=p.id and v.deleted_at is null where p.deleted_at is null and p.handle not in ('home-banner','proverka-oplaty') group by p.id,p.handle"],capture_output=True,text=True).stdout.strip().split("\n")
prods=[r.split("\t") for r in rows]
sku2p={}
for pid,h,skus in prods:
    for s in skus.split(","): sku2p[s]=pid
skus=list(sku2p)
got={}
POLE={4604:"sostav",4496:"tkan",4389:"strana",4655:"uhod"}
for i in range(0,len(skus),1000):
    last=""
    while True:
        d=ozon("/v4/product/info/attributes",{"filter":{"offer_id":skus[i:i+1000],"visibility":"ALL"},"limit":1000,"last_id":last})
        for p in d["result"]:
            pid=sku2p.get(p["offer_id"])
            if not pid: continue
            vals={POLE[a["id"]]:", ".join(x["value"] for x in a["values"]) for a in p["attributes"] if a["id"] in POLE}
            cur=got.setdefault(pid,{})
            for k,v in vals.items():
                cur.setdefault(k,{}); cur[k][v]=cur[k].get(v,0)+1
        last=d.get("last_id") or ""
        if not last or not d["result"]: break
out={}
for pid,h,_ in prods:
    g=got.get(pid,{})
    out[pid]={"handle":h, **{k:max(v,key=v.get) for k,v in g.items()}, "raznoe":[k for k,v in g.items() if len(v)>1]}
json.dump(out,open("/root/ozon_sostav.json","w"),ensure_ascii=False,indent=1)
n=len(out)
for k in ["sostav","tkan","strana","uhod"]:
    print(k, sum(1 for v in out.values() if v.get(k)), "из", n)
print("с расхождениями между размерами:", sum(1 for v in out.values() if v["raznoe"]))
print("стран:", sorted({v.get("strana") for v in out.values() if v.get("strana")}))
import itertools
for v in itertools.islice((v for v in out.values() if not v.get("sostav")),5): print("нет состава:", v["handle"])