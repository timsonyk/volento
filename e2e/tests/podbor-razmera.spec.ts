import { expect, test } from "@playwright/test"

const ЖЕНСКИЕ_БРЮКИ = "/ru/products/bryuki-palacco-klassicheskie-kapuchino-5986"

test.describe("калькулятор подбора размера", () => {
  test("подбирает размер и рост по меркам и подставляет их в карточку", async ({
    page,
  }) => {
    await page.goto(ЖЕНСКИЕ_БРЮКИ)

    const кнопка = page.locator('[data-testid="podbor-razmera-btn"]')
    await expect(кнопка).toBeVisible()
    await кнопка.click()

    const окно = page.locator('[data-testid="podbor-razmera-modal"]')
    await expect(окно).toBeVisible()

    // Вводим мерки под центр 46 / 170 (рост 170, ОТ 78, ОБ 106)
    await окно.locator('[data-testid="podbor-rost-input"]').fill("170")
    await окно.locator('[data-testid="podbor-taliya-input"]').fill("78")
    await окно.locator('[data-testid="podbor-bedra-input"]').fill("106")

    const итог = окно.locator('[data-testid="podbor-rezultat-znachenie"]')
    await expect(итог).toContainText("46")
    await expect(итог).toContainText("170")

    // Нажимаем «Выбрать 46 / 170»
    await окно.locator('[data-testid="podbor-primenit-btn"]').click()
    await expect(окно).toHaveCount(0)

    // В карточке размер и рост подставились, кнопка больше не просит «Выберите»
    const кнопкаКорзины = page.locator('[data-testid="add-product-button"]')
    await expect(кнопкаКорзины).not.toContainText("Выберите")
  })

  test("окно подбора закрывается по Escape и запоминает мерки", async ({
    page,
  }) => {
    await page.goto(ЖЕНСКИЕ_БРЮКИ)

    const куки = page.locator('[data-testid="cookie-notice"] button').first()
    if (await куки.isVisible().catch(() => false)) {
      await куки.click()
    }

    await page.locator('[data-testid="podbor-razmera-btn"]').click()
    const окно = page.locator('[data-testid="podbor-razmera-modal"]')
    await expect(окно).toBeVisible()

    await окно.locator('[data-testid="podbor-taliya-input"]').fill("72")
    await page.keyboard.press("Escape")
    await expect(окно).toHaveCount(0)

    // Повторное открытие помнит введённые мерки
    await page.locator('[data-testid="podbor-razmera-btn"]').click()
    await expect(
      page.locator('[data-testid="podbor-taliya-input"]')
    ).toHaveValue("72")
  })
})
