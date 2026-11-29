import { expect, test, type Page } from "@playwright/test"

import { войтиПокупателем, первыйТовар, положитьВКорзину, входДоступен } from "./pomoshniki"

/**
 * У каждой кнопки, ссылки и поля есть имя, которое прочтёт экранный
 * диктор: текст, aria-label, title, alt у картинки внутри или подпись
 * у поля. У картинок alt есть всегда (пустой допустим для украшений).
 * Иначе незрячий покупатель слышит «кнопка» и не знает, что она делает.
 */
const безИмени = (page: Page) =>
  page.evaluate(() => {
    const r: string[] = []
    const имя = (э: Element) =>
      (э.getAttribute("aria-label") || э.getAttribute("title") || (э as HTMLElement).innerText || "").trim() ||
      [...э.querySelectorAll("img")].map((и) => и.getAttribute("alt") || "").join("").trim() ||
      (э.getAttribute("aria-labelledby") ? "есть" : "")
    for (const э of document.querySelectorAll("a[href], button, [role=button]")) {
      const s = getComputedStyle(э as HTMLElement)
      if (s.display === "none" || s.visibility === "hidden") continue
      if (!имя(э)) r.push(`${э.tagName} ${(э as HTMLElement).outerHTML.slice(0, 120)}`)
    }
    for (const и of document.querySelectorAll("img")) {
      if (!и.hasAttribute("alt")) r.push(`IMG без alt ${и.src.slice(0, 80)}`)
    }
    for (const п of document.querySelectorAll("input:not([type=hidden]), select, textarea")) {
      const id = п.id
      const есть =
        п.getAttribute("aria-label") ||
        п.getAttribute("aria-labelledby") ||
        п.getAttribute("title") ||
        (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) ||
        п.closest("label")
      if (!есть) r.push(`ПОЛЕ ${(п as HTMLElement).outerHTML.slice(0, 120)}`)
    }
    return [...new Set(r)]
  })

const пройти = async (page: Page, адреса: string[]) => {
  for (const адрес of адреса) {
    await page.goto(адрес)
    await page.waitForLoadState("networkidle").catch(() => {})
    expect(await безИмени(page), адрес).toEqual([])
  }
}

test.describe("подписи для экранного диктора", () => {
  test("на главных страницах у кнопок, ссылок, полей и картинок есть имя", async ({ page }) => {
    test.setTimeout(120_000)
    const товар = await первыйТовар(page)
    await пройти(page, ["/ru", "/ru/store", товар, "/ru/cart", "/ru/account", "/ru/dostavka", "/ru/vozvrat", "/ru/search?q=брюки", "/ru/izbrannoe"])
  })

  test("оформление: у полей адреса и доставки есть подписи", async ({ page }) => {
    test.skip(!входДоступен(), "нужны E2E_PK и E2E_KLYUCH")
    test.setTimeout(120_000)
    await войтиПокупателем(page)
    await положитьВКорзину(page)
    await пройти(page, ["/ru/checkout?step=address", "/ru/checkout?step=delivery"])
  })

  test("проверка сама ловит кнопку без имени", async ({ page }) => {
    await page.goto("/ru/dostavka")
    await page.evaluate(() => {
      const к = document.createElement("button")
      к.innerHTML = "<svg width='10' height='10'></svg>"
      document.querySelector("main")!.prepend(к)
    })
    const найдено = await безИмени(page)
    expect(найдено).toHaveLength(1)
    expect(найдено[0]).toContain("BUTTON")
  })
})
