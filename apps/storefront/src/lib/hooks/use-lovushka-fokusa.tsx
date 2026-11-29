"use client"

import { useEffect, useRef, type ReactNode, type RefObject } from "react"

/**
 * Ловушка фокуса для окон во весь экран: поиск, меню на телефоне,
 * просмотр фото.
 *
 * Без неё Tab уводил фокус на страницу под окном, и человек с
 * клавиатурой ходил по невидимым ссылкам. Теперь Tab и Shift+Tab ходят
 * по кругу внутри окна. При открытии фокус встаёт внутрь (если его туда
 * ещё не поставили), при закрытии возвращается туда, где был до окна.
 */

const МОЖНО_ФОКУС =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const внутри = (окно: HTMLElement) =>
  Array.from(окно.querySelectorAll<HTMLElement>(МОЖНО_ФОКУС)).filter(
    (э) => э.tabIndex >= 0 && э.getClientRects().length > 0
  )

export function useЛовушкаФокуса(
  окно: RefObject<HTMLElement | null>,
  активна = true
) {
  useEffect(() => {
    if (!активна) return
    const было = document.activeElement as HTMLElement | null

    // Встаём внутрь после отрисовки: поле поиска само забирает фокус,
    // и его не перебиваем.
    const кадр = requestAnimationFrame(() => {
      const о = окно.current
      if (о && !о.contains(document.activeElement)) внутри(о)[0]?.focus()
    })

    const поTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return
      const о = окно.current
      if (!о) return
      const все = внутри(о)
      if (!все.length) {
        e.preventDefault()
        return
      }
      const первый = все[0]
      const последний = все[все.length - 1]
      const сейчас = document.activeElement
      if (!о.contains(сейчас)) {
        e.preventDefault()
        ;(e.shiftKey ? последний : первый).focus()
      } else if (e.shiftKey && сейчас === первый) {
        e.preventDefault()
        последний.focus()
      } else if (!e.shiftKey && сейчас === последний) {
        e.preventDefault()
        первый.focus()
      }
    }
    document.addEventListener("keydown", поTab)

    return () => {
      cancelAnimationFrame(кадр)
      document.removeEventListener("keydown", поTab)
      // фокус обратно, если он остался в закрытом окне или потерялся
      const сейчас = document.activeElement
      if (
        было?.isConnected &&
        (!сейчас || сейчас === document.body || окно.current?.contains(сейчас))
      ) {
        было.focus()
      }
    }
  }, [активна, окно])
}

/** То же обёрткой: где хук не вызвать (внутри render-функции Popover). */
export function ЛовушкаФокуса({ children }: { children: ReactNode }) {
  const окно = useRef<HTMLDivElement>(null)
  useЛовушкаФокуса(окно)
  return (
    <div ref={окно} className="contents">
      {children}
    </div>
  )
}
