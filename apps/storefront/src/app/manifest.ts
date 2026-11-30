import type { MetadataRoute } from "next"

/**
 * Описание сайта для телефона: как подписать ярлык, если покупатель
 * добавит магазин на главный экран, и какой значок взять.
 *
 * Без него ярлык подписывался длинным заголовком страницы. Открываем
 * обычным браузером (display: browser): отдельное «приложение» без
 * адресной строки нам не нужно, и вход по коду из письма в нём путался бы.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Volento",
    short_name: "Volento",
    description: "Интернет-магазин Volento: женские классические брюки для работы и на каждый день.",
    start_url: "/ru",
    display: "browser",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    lang: "ru",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  }
}
