import { expect, test } from "@playwright/test"

test.describe("быстрое добавление в корзину из каталога", () => {
  test("выбор размера и роста на карточке кладёт вещь в корзину, не открывая товар", async ({
    page,
  }) => {
    await page.goto("/ru/categories/bryuki")

    const карточка = page
      .locator("div.relative:has([data-testid='bystro-v-korzinu-btn'])")
      .first()
    await expect(карточка).toBeVisible()
    await карточка.hover()

    const кнопка = карточка.locator('[data-testid="bystro-v-korzinu-btn"]')
    await кнопка.click()

    const панель = карточка.locator('[data-testid="bystro-v-korzinu-panel"]')
    await expect(панель).toBeVisible()
    await expect(page).toHaveURL(/\/ru\/categories\/bryuki/)

    const размер = панель
      .locator('[data-testid^="bystro-razmer-"]:not([disabled])')
      .first()
    await expect(размер).toBeVisible()
    await размер.click()

    // Если у размера больше одного роста, выбираем первый доступный рост
    const рост = панель
      .locator('[data-testid^="bystro-rost-"]:not([disabled])')
      .first()
    const ок = панель.locator('[data-testid="bystro-v-korzinu-ok"]')

    await expect(рост.or(ок)).toBeVisible({ timeout: 10000 })
    if (await рост.isVisible()) {
      await рост.click()
    }

    await expect(ок).toBeVisible({ timeout: 15000 })
    await expect(page).toHaveURL(/\/ru\/categories\/bryuki/)

    await page.goto("/ru/cart")
    await expect(page.locator('[data-testid="product-row"]').first()).toBeVisible()
  })

  test("панель выбора размера закрывается по Escape", async ({ page }) => {
    await page.goto("/ru/categories/bryuki")

    const карточка = page
      .locator("div.relative:has([data-testid='bystro-v-korzinu-btn'])")
      .first()
    await карточка.hover()
    await карточка.locator('[data-testid="bystro-v-korzinu-btn"]').click()

    const панель = карточка.locator('[data-testid="bystro-v-korzinu-panel"]')
    await expect(панель).toBeVisible()

    await page.keyboard.press("Escape")
    await expect(панель).toHaveCount(0)
  })
})
