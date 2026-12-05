/**
 * Заводит каталог Ozon в Medusa: товары, варианты, снимки, остатки.
 *
 * Товар — модель с цветом, вариант — размер и рост. Снимки берутся уже
 * перенесённые к нам (ozon-images.json), на Ozon не ссылаемся.
 *
 * Повторный запуск безопасен: товары с уже занятым адресом пропускаются,
 * остатки просто пересчитываются.
 *
 * Запуск:
 *   sudo bash -c 'set -a; . /root/.volento-secrets; set +a; node ozon-import.js'
 *   ... --limit 5     завести только первые пять, для проверки
 *   ... --stock       только пересчитать остатки
 */

const fs = require("fs")

const BASE = "http://127.0.0.1:9000"
const КАТАЛОГ = "/home/volento/ozon-catalog.json"
const СНИМКИ = "/home/volento/ozon-images.json"

const args = process.argv.slice(2)
const ПРЕДЕЛ = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity
const ТОЛЬКО_ОСТАТКИ = args.includes("--stock")

let TOKEN = ""

async function api(method, endpoint, body) {
  for (let попытка = 1; ; попытка++) {
    let res
    try {
      res = await fetch(BASE + endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(TOKEN ? { Authorization: "Bearer " + TOKEN } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    } catch (e) {
      if (попытка >= 3) throw e
      await new Promise((r) => setTimeout(r, 2000))
      continue
    }
    const json = await res.json().catch(() => ({}))
    if (res.ok) return json
    if (res.status >= 500 && попытка < 3) {
      await new Promise((r) => setTimeout(r, 2000))
      continue
    }
    throw new Error(`${method} ${endpoint} -> ${res.status} ${JSON.stringify(json).slice(0, 300)}`)
  }
}

/** Постранично забирает список целиком. */
async function всё(endpoint, ключ, поля) {
  const out = []
  const шаг = 500
  for (let offset = 0; ; offset += шаг) {
    const sep = endpoint.includes("?") ? "&" : "?"
    const q = `${endpoint}${sep}limit=${шаг}&offset=${offset}${поля ? "&fields=" + поля : ""}`
    const стр = await api("GET", q)
    out.push(...стр[ключ])
    if (out.length >= стр.count || стр[ключ].length === 0) return out
  }
}

/** Куда класть товар: по полу и виду изделия. */
function куда(товар) {
  const вид = (товар.kind || "").toLowerCase()
  if (товар.gender === "Мужской") return "muzhskie-bryuki"
  if (вид.startsWith("блуз")) return "bluzki"
  if (вид.startsWith("юбк")) return "yubki"
  if (вид.startsWith("рубаш")) return "rubashki"
  return "bryuki"
}

async function main() {
  const каталог = JSON.parse(fs.readFileSync(КАТАЛОГ, "utf8")).slice(0, ПРЕДЕЛ)
  const снимки = fs.existsSync(СНИМКИ) ? JSON.parse(fs.readFileSync(СНИМКИ, "utf8")) : {}

  console.log(`в файле: товаров ${каталог.length}, вариантов ${каталог.reduce((s, p) => s + p.variants.length, 0)}`)
  console.log(`перенесённых снимков: ${Object.keys(снимки).length}`)

  TOKEN = (
    await api("POST", "/auth/user/emailpass", {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    })
  ).token

  const [{ stock_locations }, { sales_channels }, { shipping_profiles }] = await Promise.all([
    api("GET", "/admin/stock-locations?limit=5"),
    api("GET", "/admin/sales-channels?limit=5"),
    api("GET", "/admin/shipping-profiles?limit=5"),
  ])
  const склад = stock_locations[0]
  const канал = sales_channels[0]
  const профиль = shipping_profiles[0]
  console.log(`склад: ${склад.name} | канал продаж: ${канал.name}`)

  if (!ТОЛЬКО_ОСТАТКИ) {
    // ---- категории ----
    const было = await всё("/admin/product-categories", "product_categories", "id,name,handle")
    const поАдресу = Object.fromEntries(было.map((c) => [c.handle, c.id]))

    // женские рубашки: такой категории не было, а пять моделей есть
    if (!поАдресу["rubashki"]) {
      const { product_category } = await api("POST", "/admin/product-categories", {
        name: "Рубашки",
        handle: "rubashki",
        is_active: true,
      })
      поАдресу["rubashki"] = product_category.id
      console.log("завёл категорию «Рубашки»")
    }

    // ---- метки моделей: по ним витрина собирает цвета одной модели ----
    const меткиБыли = (await всё("/admin/product-tags", "product_tags")).reduce((m, t) => {
      m[t.value] = t.id
      return m
    }, {})
    const меткаId = {}
    for (const модель of [...new Set(каталог.map((p) => p.model))]) {
      const значение = "model:" + модель
      меткаId[модель] =
        меткиБыли[значение] || (await api("POST", "/admin/product-tags", { value: значение })).product_tag.id
    }
    console.log(`меток моделей: ${Object.keys(меткаId).length}`)

    // ---- товары ----
    const заняты = new Set((await всё("/admin/products", "products", "handle")).map((p) => p.handle))
    let создано = 0, пропущено = 0, беда = []

    for (const p of каталог) {
      if (заняты.has(p.handle)) { пропущено++; continue }

      const наши = p.images.map((u) => снимки[u]).filter(Boolean)
      const сРостом = p.heights.length > 0

      const опции = сРостом
        ? [{ title: "Размер", values: p.sizes }, { title: "Рост", values: p.heights }]
        : [{ title: "Размер", values: p.sizes }]

      const варианты = p.variants
        .filter((v) => (сРостом ? v.height : true))
        .map((v) => ({
          title: сРостом ? `${v.size} / ${v.height}` : v.size,
          sku: v.sku,
          manage_inventory: true,
          allow_backorder: false,
          options: сРостом ? { "Размер": v.size, "Рост": v.height } : { "Размер": v.size },
          prices: [{ amount: v.price, currency_code: "rub" }],
          metadata: { size: v.size, height: v.height, ozon_offer_id: v.sku },
        }))

      if (!варианты.length) { беда.push([p.handle, "не осталось вариантов"]); continue }

      const категория = поАдресу[куда(p)]

      try {
        await api("POST", "/admin/products", {
          title: p.title,
          handle: p.handle,
          description: p.description || undefined,
          status: "published",
          shipping_profile_id: профиль.id,
          sales_channels: [{ id: канал.id }],
          tags: [{ id: меткаId[p.model] }],
          ...(категория ? { categories: [{ id: категория }] } : {}),
          ...(наши.length ? { images: наши.map((url) => ({ url })), thumbnail: наши[0] } : {}),
          metadata: p.metadata,
          options: опции,
          variants: варианты,
        })
        создано++
        if (создано % 20 === 0 || создано === 1) {
          console.log(`  ${создано} из ${каталог.length - пропущено}  ${p.title}`)
        }
      } catch (e) {
        беда.push([p.handle, e.message.slice(0, 200)])
      }
    }

    console.log(`товары: создано ${создано}, пропущено как уже заведённые ${пропущено}, не вышло ${беда.length}`)
    for (const [h, m] of беда.slice(0, 8)) console.log(`   ${h}: ${m}`)
  }

  // ---- остатки ----
  const сколько = {}
  for (const p of каталог) for (const v of p.variants) сколько[v.sku] = v.qty

  const позиции = await всё("/admin/inventory-items", "inventory_items", "id,sku,*location_levels")
  const наши = позиции.filter((i) => i.sku && сколько[i.sku] !== undefined)
  console.log(`позиций учёта: ${позиции.length}, из них наших: ${наши.length}`)

  const создать = [], обновить = []
  for (const i of наши) {
    const уровень = (i.location_levels ?? []).find((l) => l.location_id === склад.id)
    const строка = { inventory_item_id: i.id, location_id: склад.id, stocked_quantity: сколько[i.sku] }
    if (уровень) {
      if (уровень.stocked_quantity !== сколько[i.sku]) обновить.push({ ...строка, id: уровень.id })
    } else {
      создать.push(строка)
    }
  }

  const пачка = 200
  for (const [имя, список] of [["заведено", создать], ["обновлено", обновить]]) {
    for (let n = 0; n < список.length; n += пачка) {
      const кусок = список.slice(n, n + пачка)
      await api(
        "POST",
        "/admin/inventory-items/location-levels/batch",
        имя === "заведено" ? { create: кусок } : { update: кусок }
      )
      console.log(`  остатки ${имя}: ${Math.min(n + пачка, список.length)}/${список.length}`)
    }
  }

  const сумма = наши.reduce((s, i) => s + сколько[i.sku], 0)
  const вналичии = наши.filter((i) => сколько[i.sku] > 0).length
  console.log(`ГОТОВО. Остатки проставлены: ${сумма} шт. на ${вналичии} вариантах.`)
}

main().catch((e) => {
  console.error("ОШИБКА:", e.message)
  process.exit(1)
})
