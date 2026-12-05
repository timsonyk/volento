/**
 * Снимает с публикации товары без фотографии или без цены.
 *
 * Правило на входе не пускает такие в публикацию, но те, что попали
 * туда раньше, оно не трогает. Эта уборка проходит по уже
 * опубликованным и приводит их в соответствие.
 *
 * Без --правда только показывает, что будет снято.
 */
const BASE = "http://localhost:9000"
const ПРАВДА = process.argv.includes("--правда")

const зов = async (m, p, b, k) => {
  const h = { "Content-Type": "application/json" }
  if (k) h.Authorization = "Bearer " + k
  const r = await fetch(BASE + p, { method: m, headers: h, ...(b ? { body: JSON.stringify(b) } : {}) })
  const t = await r.text()
  let j; try { j = JSON.parse(t) } catch { j = t }
  if (!r.ok) throw new Error(`${m} ${p} -> ${r.status} ${JSON.stringify(j).slice(0, 200)}`)
  return j
}

const main = async () => {
  const k = (await зов("POST", "/auth/user/emailpass", {
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).token

  const все = []
  for (let сдвиг = 0; ; сдвиг += 50) {
    const { products } = await зов("GET",
      `/admin/products?limit=50&offset=${сдвиг}&status[]=published` +
      `&fields=id,title,handle,%2Bimages.id,%2Bvariants.prices.amount`, null, k)
    if (!products?.length) break
    все.push(...products)
    if (products.length < 50) break
  }
  console.log(`опубликованных товаров: ${все.length}`)

  const пустые = все.filter((т) => {
    const безФото = !(т.images ?? []).length && !т.thumbnail
    const безЦены = !(т.variants ?? []).some((в) =>
      (в?.prices ?? []).some((ц) => Number(ц?.amount) > 0))
    return безФото || безЦены
  })

  console.log(`без фотографии или без цены: ${пустые.length}`)
  for (const т of пустые) {
    const безФото = !(т.images ?? []).length && !т.thumbnail
    const безЦены = !(т.variants ?? []).some((в) =>
      (в?.prices ?? []).some((ц) => Number(ц?.amount) > 0))
    console.log(`  ${т.title}  — нет ${[безФото && "фото", безЦены && "цены"].filter(Boolean).join(" и ")}`)
  }

  if (!ПРАВДА) {
    console.log("\nПРОБА: ничего не изменено.")
    return
  }
  let снято = 0
  for (const т of пустые) {
    await зов("POST", `/admin/products/${т.id}`, { status: "draft" }, k)
    снято++
  }
  console.log(`\nГОТОВО: снято с публикации ${снято}`)
}
main().catch((e) => { console.error("сломалось:", e.message); process.exit(1) })