import { expect, test } from "@playwright/test"

test.describe("быстрое добавление в корзину из каталога", () => {
  test("выбор размера и роста на карточке кладёт вещь в корзину, не открывая товар", async ({
    page,
  }) => {
    await page.goto("/ru/categories/bryuki")

    const блок = page.locator('[data-testid="bystro-v-korzinu"]').first()
    const карточка = блок.locator("..")
    await expect(карточка).toBeVisible()
    await карточка.hover()

    const кнопка = блок.locator('[data-testid="bystro-v-korzinu-btn"]')
    await кнопка.click()

    const панель = блок.locator('[data-testid="bystro-v-korzinu-panel"]')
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

    const блок = page.locator('[data-testid="bystro-v-korzinu"]').first()
    await блок.locator("..").hover()
    await блок.locator('[data-testid="bystro-v-korzinu-btn"]').click()

    const панель = блок.locator('[data-testid="bystro-v-korzinu-panel"]')
    await expect(панель).toBeVisible()

    await page.keyboard.press("Escape")
    await expect(панель).toHaveCount(0)
  })
})
