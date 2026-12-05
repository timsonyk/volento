/**
 * Убирает из магазина остатки заготовки Medusa: демонстрационные
 * способы доставки и пустые дубли, а также европейский регион.
 *
 * Без --правда только показывает, что будет сделано.
 */
const BASE = "http://localhost:9000"
const ПРАВДА = process.argv.includes("--правда")

const зов = async (m, p, b, k) => {
  const h = { "Content-Type": "application/json" }
  if (k) h.Authorization = "Bearer " + k
  const r = await fetch(BASE + p, { method: m, headers: h, ...(b ? { body: JSON.stringify(b) } : {}) })
  const t = await r.text()
  let j; try { j = JSON.parse(t) } catch { j = t }
  if (!r.ok) throw new Error(`${m} ${p} -> ${r.status} ${JSON.stringify(j).slice(0, 220)}`)
  return j
}

const main = async () => {
  const k = (await зов("POST", "/auth/user/emailpass", {
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).token

  console.log("=== СПОСОБЫ ДОСТАВКИ ===")
  const { shipping_options: способы } = await зов("GET",
    "/admin/shipping-options?limit=50&fields=id,name,provider_id,%2Bprices.amount,%2Brules.id", null, k)

  const кСносу = []
  for (const с of способы ?? []) {
    const цен = (с.prices ?? []).length
    const демо = с.provider_id === "manual_manual"
    const пустой = с.provider_id === "apiship_apiship" && цен === 0
    const метка = демо ? "демо из заготовки" : пустой ? "без цены, не работает" : "оставляем"
    console.log(`  ${с.name.padEnd(22)} ${String(с.provider_id).padEnd(18)} цен ${цен}  -> ${метка}`)
    if (демо || пустой) кСносу.push(с)
  }

  console.log("\n=== РЕГИОНЫ ===")
  const { regions } = await зов("GET", "/admin/regions?limit=20&fields=id,name,currency_code", null, k)
  const лишние = (regions ?? []).filter((р) => р.currency_code !== "rub")
  for (const р of regions ?? [])
    console.log(`  ${р.name.padEnd(12)} ${р.currency_code}  -> ${р.currency_code === "rub" ? "оставляем" : "убираем"}`)

  if (!ПРАВДА) {
    console.log(`\nПРОБА: убрало бы способов ${кСносу.length}, регионов ${лишние.length}`)
    return
  }

  let сн = 0, сб = 0
  for (const с of кСносу) {
    try { await зов("DELETE", `/admin/shipping-options/${с.id}`, null, k); сн++ }
    catch (e) { сб++; console.log(`  не смог убрать «${с.name}»: ${e.message.slice(0, 120)}`) }
  }
  console.log(`\nспособов доставки убрано: ${сн}, не вышло: ${сб}`)

  let рс = 0, рсб = 0
  for (const р of лишние) {
    try { await зов("DELETE", `/admin/regions/${р.id}`, null, k); рс++ }
    catch (e) { рсб++; console.log(`  не смог убрать регион «${р.name}»: ${e.message.slice(0, 120)}`) }
  }
  console.log(`регионов убрано: ${рс}, не вышло: ${рсб}`)
}
main().catch((e) => { console.error("сломалось:", e.message); process.exit(1) })