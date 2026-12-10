"use client"

import { addToCart } from "@lib/data/cart"
import { сообщитьОКорзине } from "@lib/util/sobytie-korziny"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"

/**
 * Быстрое добавление в корзину прямо из карточки каталога.
 *
 * Лежит поверх фото рядом с <Сердечко> вне ссылки карточки, чтобы нажатия
 * не открывали страницу товара. Контейнер повторяет aspect-[2/3] фото,
 * поэтому панель выбора размера и роста всегда привязана к нижней кромке
 * снимка и не перекрывает название с ценой.
 */

const РАЗМЕР = "размер"
const РОСТ = "рост"

const числом = (з: string) => {
  const n = Number(String(з).replace(/\D/g, ""))
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER
}

type Вариант = {
  id: string
  размер: string | null
  рост: string | null
  вНаличии: boolean
}

type РазмерИнфо = {
  значение: string
  есть: boolean
  роста: { значение: string; variantId: string; есть: boolean }[]
  единственныйId: string | null
}

function разобратьВарианты(product: HttpTypes.StoreProduct): {
  размеры: РазмерИнфо[]
  единственныйБезРазмера: string | null
  естьВНаличии: boolean
} {
  const raw = product.variants ?? []
  if (!raw.length) {
    return { размеры: [], единственныйБезРазмера: null, естьВНаличии: false }
  }

  const варианты: Вариант[] = raw.map((в) => {
    let размер: string | null = null
    let рост: string | null = null
    for (const о of в.options ?? []) {
      const имя = (о.option?.title ?? "").trim().toLowerCase()
      const знач = о.value?.trim() || null
      if (имя === РАЗМЕР) размер = знач
      if (имя === РОСТ) рост = знач
    }
    const вНаличии =
      в.manage_inventory === false ||
      в.allow_backorder === true ||
      typeof в.inventory_quantity !== "number" ||
      в.inventory_quantity > 0
    return { id: в.id, размер, рост, вНаличии }
  })

  const естьВНаличии = варианты.some((в) => в.вНаличии)
  const сРазмером = варианты.filter((в) => в.размер)

  if (!сРазмером.length) {
    const первый = варианты.find((в) => в.вНаличии)
    return {
      размеры: [],
      единственныйБезРазмера: первый?.id ?? null,
      естьВНаличии,
    }
  }

  const карта = new Map<string, Вариант[]>()
  for (const в of сРазмером) {
    const список = карта.get(в.размер!) ?? []
    список.push(в)
    карта.set(в.размер!, список)
  }

  const размеры: РазмерИнфо[] = Array.from(карта.entries())
    .map(([значение, список]) => {
      const доступные = список.filter((в) => в.вНаличии)
      const естьРост = список.some((в) => Boolean(в.рост))
      const ростаMap = new Map<
        string,
        { значение: string; variantId: string; есть: boolean }
      >()

      if (естьРост) {
        for (const в of список) {
          if (!в.рост) continue
          const пред = ростаMap.get(в.рост)
          if (!пред || (!пред.есть && в.вНаличии)) {
            ростаMap.set(в.рост, {
              значение: в.рост,
              variantId: в.id,
              есть: в.вНаличии,
            })
          }
        }
      }

      const роста = Array.from(ростаMap.values()).sort(
        (a, b) => числом(a.значение) - числом(b.значение)
      )
      const доступныеРоста = роста.filter((р) => р.есть)

      // Если роста нет или для этого размера доступен ровно один рост —
      // кладём в корзину сразу по клику на размер.
      let единственныйId: string | null = null
      if (!естьРост && доступные.length > 0) {
        единственныйId = доступные[0].id
      } else if (естьРост && доступныеРоста.length === 1) {
        единственныйId = доступныеРоста[0].variantId
      }

      return {
        значение,
        есть: доступные.length > 0,
        роста,
        единственныйId,
      }
    })
    .sort((a, b) => числом(a.значение) - числом(b.значение))

  return { размеры, единственныйБезРазмера: null, естьВНаличии }
}

export default function БыстроВКорзину({
  product,
}: {
  product: HttpTypes.StoreProduct
}) {
  const router = useRouter()
  const params = useParams()
  const countryCode = (params?.countryCode as string) || "ru"

  const [открыто, setОткрыто] = useState(false)
  const [выбранныйРазмер, setВыбранныйРазмер] = useState<string | null>(null)
  const [добавляем, setДобавляем] = useState(false)
  const [добавлено, setДобавлено] = useState<string | null>(null)
  const [ошибка, setОшибка] = useState<string | null>(null)

  const панельRef = useRef<HTMLDivElement>(null)
  const кнопкаRef = useRef<HTMLButtonElement>(null)

  const { размеры, единственныйБезРазмера, естьВНаличии } = useMemo(
    () => разобратьВарианты(product),
    [product]
  )

  useEffect(() => {
    if (!открыто) return

    const поНажатию = (e: MouseEvent) => {
      if (
        панельRef.current &&
        !панельRef.current.contains(e.target as Node)
      ) {
        setОткрыто(false)
        setВыбранныйРазмер(null)
        setОшибка(null)
      }
    }

    const поКлавише = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setОткрыто(false)
        setВыбранныйРазмер(null)
        setОшибка(null)
        кнопкаRef.current?.focus()
      }
    }

    document.addEventListener("mousedown", поНажатию)
    document.addEventListener("keydown", поКлавише)
    return () => {
      document.removeEventListener("mousedown", поНажатию)
      document.removeEventListener("keydown", поКлавише)
    }
  }, [открыто])

  useEffect(() => {
    if (!добавлено) return
    const таймер = setTimeout(() => {
      setДобавлено(null)
      setОткрыто(false)
      setВыбранныйРазмер(null)
    }, 2800)
    return () => clearTimeout(таймер)
  }, [добавлено])

  if (!естьВНаличии) {
    return null
  }

  const положить = async (variantId: string, подпись: string) => {
    if (добавляем) return
    setДобавляем(true)
    setОшибка(null)
    try {
      await addToCart({ variantId, quantity: 1, countryCode })
      router.refresh()
      сообщитьОКорзине()
      setДобавлено(подпись)
      setВыбранныйРазмер(null)
    } catch (e) {
      setОшибка(
        e instanceof Error && /[а-яё]/i.test(e.message)
          ? e.message
          : "Не получилось добавить в корзину"
      )
    } finally {
      setДобавляем(false)
    }
  }

  const открытьИлиПоложить = () => {
    if (единственныйБезРазмера) {
      setОткрыто(true)
      void положить(единственныйБезРазмера, "")
      return
    }
    setДобавлено(null)
    setОшибка(null)
    setВыбранныйРазмер(null)
    setОткрыто(true)
  }

  const текущийРазмер = выбранныйРазмер
    ? размеры.find((р) => р.значение === выбранныйРазмер) ?? null
    : null

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-[2/3]"
      ref={панельRef}
      data-testid="bystro-v-korzinu"
    >
      {!открыто ? (
        <button
          ref={кнопкаRef}
          type="button"
          onClick={открытьИлиПоложить}
          aria-label="Быстро добавить в корзину"
          data-testid="bystro-v-korzinu-btn"
          className="pointer-events-auto absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center border border-rule bg-paper/95 text-ink transition-opacity duration-200 hover:border-ink hover:bg-ink hover:text-paper xsmall:inset-x-2 xsmall:right-2 xsmall:bottom-2 xsmall:w-auto xsmall:gap-x-1.5 xsmall:px-3 xsmall:opacity-0 xsmall:group-hover/card:opacity-100 xsmall:focus-visible:opacity-100"
        >
          <svg
            aria-hidden
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span className="hidden text-xs tracking-wide xsmall:inline">
            В корзину
          </span>
        </button>
      ) : (
        <div
          role="region"
          aria-label="Быстрый выбор размера"
          data-testid="bystro-v-korzinu-panel"
          className="pointer-events-auto absolute inset-x-0 bottom-0 border-t border-rule bg-paper/95 px-2.5 py-2.5 backdrop-blur-sm"
        >
          {добавлено !== null ? (
            <div className="flex items-center justify-between gap-2 text-xs text-ink">
              <span data-testid="bystro-v-korzinu-ok">
                {добавлено ? `В корзине (${добавлено})` : "Добавлено в корзину"}
              </span>
              <LocalizedClientLink
                href="/cart"
                className="shrink-0 underline underline-offset-4 hover:text-muted"
              >
                Открыть
              </LocalizedClientLink>
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-ink">
                  {текущийРазмер && (
                    <button
                      type="button"
                      onClick={() => {
                        setВыбранныйРазмер(null)
                        setОшибка(null)
                      }}
                      aria-label="Вернуться к выбору размера"
                      className="flex h-5 w-5 items-center justify-center text-ink hover:text-muted"
                    >
                      <svg
                        aria-hidden
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M15 6 9 12l6 6" />
                      </svg>
                    </button>
                  )}
                  <span>
                    {добавляем
                      ? "Добавляем..."
                      : текущийРазмер
                      ? `Размер ${текущийРазмер.значение}, рост`
                      : "Выберите размер"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setОткрыто(false)
                    setВыбранныйРазмер(null)
                    setОшибка(null)
                    кнопкаRef.current?.focus()
                  }}
                  aria-label="Закрыть выбор размера"
                  className="flex h-6 w-6 items-center justify-center text-ink hover:text-muted"
                >
                  <svg
                    aria-hidden
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>

              {!текущийРазмер ? (
                <div className="flex flex-wrap gap-1">
                  {размеры.map((р) => (
                    <button
                      key={р.значение}
                      type="button"
                      disabled={!р.есть || добавляем}
                      onClick={() => {
                        if (р.единственныйId) {
                          const единственныйРост =
                            р.роста.length === 1 ? ` / ${р.роста[0].значение}` : ""
                          void положить(
                            р.единственныйId,
                            `${р.значение}${единственныйРост}`
                          )
                        } else {
                          setВыбранныйРазмер(р.значение)
                          setОшибка(null)
                        }
                      }}
                      data-testid={`bystro-razmer-${р.значение}`}
                      className={
                        р.есть
                          ? "h-7 min-w-[34px] border border-rule bg-paper px-1.5 text-xs text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-50"
                          : "h-7 min-w-[34px] cursor-not-allowed border border-rule/60 bg-paper px-1.5 text-xs text-muted line-through"
                      }
                    >
                      {р.значение}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {текущийРазмер.роста.map((рост) => (
                    <button
                      key={рост.значение}
                      type="button"
                      disabled={!рост.есть || добавляем}
                      onClick={() =>
                        void положить(
                          рост.variantId,
                          `${текущийРазмер.значение} / ${рост.значение}`
                        )
                      }
                      data-testid={`bystro-rost-${рост.значение}`}
                      className={
                        рост.есть
                          ? "h-7 min-w-[40px] border border-rule bg-paper px-2 text-xs text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-50"
                          : "h-7 min-w-[40px] cursor-not-allowed border border-rule/60 bg-paper px-2 text-xs text-muted line-through"
                      }
                    >
                      {рост.значение}
                    </button>
                  ))}
                </div>
              )}

              {ошибка && (
                <p className="mt-1.5 text-xs text-ink" role="alert">
                  {ошибка}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
