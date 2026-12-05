/**
 * Переносит снимки товаров с Ozon к нам: скачивает и кладёт в файловое
 * хранилище Medusa, чтобы каталог не зависел от чужого CDN.
 *
 * Соответствие «ссылка Ozon → наша ссылка» копится в ozon-images.json.
 * Скрипт можно прерывать и запускать снова — уже перенесённое пропускается.
 *
 * Запуск:
 *   sudo bash -c 'set -a; . /root/.volento-secrets; set +a; node ozon-images.js'
 */

const fs = require("fs")

const BASE = "http://127.0.0.1:9000"
const КАТАЛОГ = "/home/volento/ozon-catalog.json"
const КЭШ = "/home/volento/ozon-images.json"
const ПОТОКОВ = 6

let TOKEN = ""

async function войти() {
  const r = await fetch(BASE + "/auth/user/emailpass", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    }),
  })
  const j = await r.json()
  if (!j.token) throw new Error("не удалось войти в админку")
  TOKEN = j.token
}

/** Скачивает снимок и кладёт в хранилище Medusa. Возвращает нашу ссылку. */
async function перенести(ссылка) {
  const ответ = await fetch(ссылка, {
    headers: {
      // без заголовка браузера Ozon отдаёт заглушку
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
    },
  })
  if (!ответ.ok) throw new Error(`скачивание ${ответ.status}`)
  const байты = Buffer.from(await ответ.arrayBuffer())
  if (байты.length < 900) throw new Error(`подозрительно мало: ${байты.length} б`)

  const тип = ответ.headers.get("content-type") || "image/jpeg"
  const расш = тип.includes("webp") ? "webp" : tип2(тип)
  const имя = ссылка.split("/").pop().split("?")[0].replace(/\.[^.]+$/, "") + "." + расш

  const форма = new FormData()
  форма.append("files", new Blob([байты], { type: тип }), имя)

  const up = await fetch(BASE + "/admin/uploads", {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN },
    body: форма,
  })
  const j = await up.json().catch(() => ({}))
  if (!up.ok) throw new Error(`загрузка ${up.status} ${JSON.stringify(j).slice(0, 160)}`)
  const url = (j.files || j.uploads || [])[0]?.url
  if (!url) throw new Error("хранилище не вернуло ссылку")
  return url
}

function tип2(t) {
  if (t.includes("png")) return "png"
  if (t.includes("avif")) return "avif"
  return "jpg"
}

async function main() {
  const каталог = JSON.parse(fs.readFileSync(КАТАЛОГ, "utf8"))
  const все = [...new Set(каталог.flatMap((p) => p.images))]

  const кэш = fs.existsSync(КЭШ) ? JSON.parse(fs.readFileSync(КЭШ, "utf8")) : {}
  const надо = все.filter((u) => !кэш[u])

  console.log(`снимков всего ${все.length}, уже перенесено ${все.length - надо.length}, осталось ${надо.length}`)
  if (!надо.length) return

  await войти()

  let сделано = 0
  const ошибки = []
  const очередь = [...надо]

  const работник = async () => {
    for (;;) {
      const u = очередь.shift()
      if (!u) return
      try {
        кэш[u] = await перенести(u)
      } catch (e) {
        ошибки.push([u, e.message])
      }
      сделано++
      if (сделано % 50 === 0) {
        fs.writeFileSync(КЭШ, JSON.stringify(кэш))
        console.log(`  ${сделано}/${надо.length}, ошибок ${ошибки.length}`)
      }
    }
  }

  await Promise.all(Array.from({ length: ПОТОКОВ }, работник))
  fs.writeFileSync(КЭШ, JSON.stringify(кэш))

  console.log(`ГОТОВО. Перенесено ${Object.keys(кэш).length}, ошибок ${ошибки.length}`)
  for (const [u, m] of ошибки.slice(0, 10)) console.log(`   ${m}: ${u}`)
}

main().catch((e) => {
  console.error("ОШИБКА:", e.message)
  process.exit(1)
})
