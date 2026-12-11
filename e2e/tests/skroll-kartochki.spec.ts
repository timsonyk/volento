import { expect, test } from "@playwright/test"

const ТОВАР = "/ru/products/bryuki-klassicheskie-sero-siniy"

test.describe("независимый скролл колонок в карточке товара", () => {
  test("на компьютере колесо над фото крутит только фото, а справа — только правую часть", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "на телефоне колонки идут одна под другой")

    await page.goto(ТОВАР)

    const фото = page.locator('[data-testid="product-gallery-scroll"]')
    const инфо = page.locator('[data-testid="product-info-scroll"]')
    await expect(фото).toBeVisible()
    await expect(инфо).toBeVisible()

    // Раскрываем вкладки описания, чтобы правая колонка гарантированно была выше окна
    const кнопкиВкладок = инфо.locator("button[aria-expanded='false']")
    const всего = await кнопкиВкладок.count()
    for (let i = 0; i < Math.min(всего, 2); i++) {
      await кнопкиВкладок.first().click()
    }

    // Возвращаем обе колонки и окно в начало после кликов по вкладкам
    await page.evaluate(() => {
      document.querySelector('[data-testid="product-gallery-scroll"]')!.scrollTop = 0
      document.querySelector('[data-testid="product-info-scroll"]')!.scrollTop = 0
      window.scrollTo(0, 0)
    })

    const фотоBox = (await фото.boundingBox())!
    const инфоBox = (await инфо.boundingBox())!

    // 1. Курсор над фотографиями слева — скроллятся только фотографии
    await page.mouse.move(
      фотоBox.x + фотоBox.width / 2,
      фотоBox.y + фотоBox.height / 2
    )
    await page.mouse.wheel(0, 450)
    await page.waitForTimeout(250)

    const послеФото = await page.evaluate(() => ({
      foto: document.querySelector('[data-testid="product-gallery-scroll"]')!
        .scrollTop,
      info: document.querySelector('[data-testid="product-info-scroll"]')!
        .scrollTop,
      win: window.scrollY,
    }))

    expect(послеФото.foto).toBeGreaterThan(100)
    expect(послеФото.info).toBe(0)
    expect(послеФото.win).toBe(0)

    // 2. Курсор справа — скроллится только правая часть, фото остаётся на месте
    await page.mouse.move(
      инфоBox.x + инфоBox.width * 0.75,
      инфоBox.y + инфоBox.height / 2
    )
    await page.mouse.wheel(0, 350)
    await page.waitForTimeout(250)

    const послеИнфо = await page.evaluate(() => ({
      foto: document.querySelector('[data-testid="product-gallery-scroll"]')!
        .scrollTop,
      info: document.querySelector('[data-testid="product-info-scroll"]')!
        .scrollTop,
      win: window.scrollY,
    }))

    expect(послеИнфо.info).toBeGreaterThan(50)
    expect(послеИнфо.foto).toBe(послеФото.foto)
  })
})
