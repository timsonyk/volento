"use client"

import { useЛовушкаФокуса } from "@lib/hooks/use-lovushka-fokusa"
import { Мерки, подобратьРазмер } from "@lib/util/podbor-razmera"
import { useEffect, useMemo, useRef, useState } from "react"

const КЛЮЧ_МЕРОК = "volento_merki"

const НАЧАЛЬНЫЕ_ЖЕНСКИЕ: Мерки = { рост: 170, талия: 74, бедра: 102 }
const НАЧАЛЬНЫЕ_МУЖСКИЕ: Мерки = { рост: 182, талия: 92, бедра: 108 }

type Props = {
  мужское: boolean
  всеРазмерыТовара: string[]
  размерыВНаличии: Set<string>
  всеРостаТовара: string[]
  ростаУРазмера: Map<string, Set<string>>
  выбрать: (размер: string, рост: string | null) => void
}

function прочитатьМерки(мужское: boolean): Мерки {
  const база = мужское ? НАЧАЛЬНЫЕ_МУЖСКИЕ : НАЧАЛЬНЫЕ_ЖЕНСКИЕ
  try {
    const raw = JSON.parse(localStorage.getItem(КЛЮЧ_МЕРОК) || "{}")
    const ключ = мужское ? "m" : "w"
    const запись = raw?.[ключ]
    if (
      запись &&
      typeof запись.рост === "number" &&
      typeof запись.талия === "number" &&
      typeof запись.бедра === "number"
    ) {
      return запись
    }
  } catch {
    // без localStorage просто начинаем со средних мерок
  }
  return база
}

function сохранитьМерки(мужское: boolean, мерки: Мерки) {
  try {
    const raw = JSON.parse(localStorage.getItem(КЛЮЧ_МЕРОК) || "{}")
    const ключ = мужское ? "m" : "w"
    localStorage.setItem(
      КЛЮЧ_МЕРОК,
      JSON.stringify({ ...(raw && typeof raw === "object" ? raw : {}), [ключ]: мерки })
    )
  } catch {
    // игнорируем недоступность хранилища
  }
}

export default function ПодборРазмера({
  мужское,
  всеРазмерыТовара,
  размерыВНаличии,
  всеРостаТовара,
  ростаУРазмера,
  выбрать,
}: Props) {
  const [открыт, setОткрыт] = useState(false)
  const [мерки, setМерки] = useState<Мерки>(() =>
    мужское ? НАЧАЛЬНЫЕ_МУЖСКИЕ : НАЧАЛЬНЫЕ_ЖЕНСКИЕ
  )
  const [подсказка, setПодсказка] = useState(false)
  const окноRef = useRef<HTMLDivElement>(null)

  useЛовушкаФокуса(окноRef, открыт)

  // Подгружаем сохранённые мерки при открытии
  useEffect(() => {
    if (!открыт) return
    setМерки(прочитатьМерки(мужское))
  }, [открыт, мужское])

  // Закрытие по Escape и блокировка скролла фона
  useEffect(() => {
    if (!открыт) return
    const было = document.body.style.overflow
    document.body.style.overflow = "hidden"

    const поКлавише = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setОткрыт(false)
      }
    }
    document.addEventListener("keydown", поКлавише)
    return () => {
      document.body.style.overflow = было
      document.removeEventListener("keydown", поКлавише)
    }
  }, [открыт])

  const естьЧисловыеРазмеры = useMemo(
    () => всеРазмерыТовара.some((р) => /\d/.test(р)),
    [всеРазмерыТовара]
  )

  const результат = useMemo(
    () =>
      подобратьРазмер({
        мерки,
        мужское,
        всеРазмерыТовара,
        размерыВНаличии,
        всеРостаТовара,
        ростаУРазмера,
      }),
    [мерки, мужское, всеРазмерыТовара, размерыВНаличии, всеРостаТовара, ростаУРазмера]
  )

  if (!естьЧисловыеРазмеры) {
    return null
  }

  const изменить = (поле: keyof Мерки, значение: number) => {
    const очищенное = Number.isFinite(значение) ? значение : мерки[поле]
    const новые = { ...мерки, [поле]: очищенное }
    setМерки(новые)
    сохранитьМерки(мужское, новые)
  }

  const применить = (размер: string, рост: string | null) => {
    сохранитьМерки(мужское, мерки)
    выбрать(размер, рост)
    setОткрыт(false)
  }

  const естьРост = всеРостаТовара.length > 0
  const отМин = мужское ? 78 : 54
  const отМакс = мужское ? 140 : 118
  const обМин = мужское ? 94 : 82
  const обМакс = мужское ? 156 : 142
  const ростМин = мужское ? 164 : 152
  const ростМакс = мужское ? 202 : 188

  return (
    <>
      <button
        type="button"
        onClick={() => setОткрыт(true)}
        className="text-sm text-ink underline underline-offset-4 transition-opacity hover:opacity-60"
        data-testid="podbor-razmera-btn"
      >
        Подобрать размер
      </button>

      {открыт && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-ink/45 p-0 backdrop-blur-[1px] small:items-center small:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setОткрыт(false)
            }
          }}
        >
          <div
            ref={окноRef}
            role="dialog"
            aria-modal="true"
            aria-label="Подбор размера"
            data-testid="podbor-razmera-modal"
            className="max-h-[92vh] w-full overflow-y-auto border border-rule bg-paper px-5 pb-6 pt-5 text-ink shadow-xl small:max-w-[440px] small:px-7 small:py-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-rule pb-4">
              <div>
                <h2 className="text-lg font-normal tracking-tight text-ink">
                  Подбор размера Volento
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  По таблице обмеров модели, без запаса на усадку
                </p>
              </div>
              <button
                type="button"
                onClick={() => setОткрыт(false)}
                aria-label="Закрыть подбор размера"
                className="flex h-8 w-8 shrink-0 items-center justify-center text-ink transition-opacity hover:opacity-60"
              >
                <svg
                  aria-hidden
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-5">
              {естьРост && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="podbor-rost"
                      className="text-sm text-ink"
                    >
                      Ваш рост
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="podbor-rost"
                        type="number"
                        inputMode="numeric"
                        min={ростМин}
                        max={ростМакс}
                        value={мерки.рост}
                        onChange={(e) => изменить("рост", Number(e.target.value))}
                        data-testid="podbor-rost-input"
                        className="h-9 w-16 border border-rule bg-paper px-2 text-right text-base text-ink focus:border-ink focus:outline-none"
                      />
                      <span className="text-sm text-muted">см</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Ползунок роста в сантиметрах"
                    min={ростМин}
                    max={ростМакс}
                    value={Math.min(ростМакс, Math.max(ростМин, мерки.рост))}
                    onChange={(e) => изменить("рост", Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-ink"
                  />
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="podbor-taliya" className="text-sm text-ink">
                    Обхват талии (ОТ)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="podbor-taliya"
                      type="number"
                      inputMode="numeric"
                      min={отМин}
                      max={отМакс}
                      value={мерки.талия}
                      onChange={(e) => изменить("талия", Number(e.target.value))}
                      data-testid="podbor-taliya-input"
                      className="h-9 w-16 border border-rule bg-paper px-2 text-right text-base text-ink focus:border-ink focus:outline-none"
                    />
                    <span className="text-sm text-muted">см</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Ползунок обхвата талии в сантиметрах"
                  min={отМин}
                  max={отМакс}
                  value={Math.min(отМакс, Math.max(отМин, мерки.талия))}
                  onChange={(e) => изменить("талия", Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-ink"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="podbor-bedra" className="text-sm text-ink">
                    Обхват бёдер (ОБ)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="podbor-bedra"
                      type="number"
                      inputMode="numeric"
                      min={обМин}
                      max={обМакс}
                      value={мерки.бедра}
                      onChange={(e) => изменить("бедра", Number(e.target.value))}
                      data-testid="podbor-bedra-input"
                      className="h-9 w-16 border border-rule bg-paper px-2 text-right text-base text-ink focus:border-ink focus:outline-none"
                    />
                    <span className="text-sm text-muted">см</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Ползунок обхвата бёдер в сантиметрах"
                  min={обМин}
                  max={обМакс}
                  value={Math.min(обМакс, Math.max(обМин, мерки.бедра))}
                  onChange={(e) => изменить("бедра", Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-ink"
                />
              </div>
            </div>

            {результат && (
              <div
                className="mt-6 border border-rule bg-mist/60 p-4"
                data-testid="podbor-rezultat"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs uppercase tracking-wider text-muted">
                    Рекомендуем
                  </span>
                  <span className="text-xs text-ink">
                    {результат.вНаличии ? "Есть в наличии" : "Сейчас нет в наличии"}
                  </span>
                </div>

                <div
                  className="mt-1 text-2xl font-normal tracking-tight text-ink"
                  data-testid="podbor-rezultat-znachenie"
                >
                  Размер {результат.размер}
                  {результат.рост ? ` / рост ${результат.рост}` : ""}
                </div>

                <p className="mt-2 text-sm leading-snug text-ink">
                  {результат.пояснение}
                </p>
                {результат.шовПодсказка && (
                  <p className="mt-1 text-xs text-muted">
                    {результат.шовПодсказка}
                  </p>
                )}

                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => применить(результат.размер, результат.рост)}
                    data-testid="podbor-primenit-btn"
                    className="h-12 w-full bg-ink px-4 text-sm tracking-wide text-paper transition-opacity hover:opacity-85"
                  >
                    {результат.вНаличии
                      ? `Выбрать ${результат.размер}${результат.рост ? ` / ${результат.рост}` : ""}`
                      : `Выбрать ${результат.размер}${результат.рост ? ` / ${результат.рост}` : ""} и узнать о поступлении`}
                  </button>

                  {!результат.вНаличии && результат.соседВНаличии && (
                    <button
                      type="button"
                      onClick={() =>
                        применить(результат.соседВНаличии!, результат.рост)
                      }
                      className="h-10 w-full border border-ink bg-paper px-4 text-sm text-ink transition-colors hover:bg-ink hover:text-paper"
                    >
                      В наличии рядом: выбрать {результат.соседВНаличии}
                      {результат.рост ? ` / ${результат.рост}` : ""}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-4">
              <button
                type="button"
                aria-expanded={подсказка}
                onClick={() => setПодсказка((v) => !v)}
                className="text-xs text-muted underline underline-offset-4 hover:text-ink"
              >
                {подсказка ? "Скрыть подсказку" : "Как правильно снять мерки?"}
              </button>
              {подсказка && (
                <div className="mt-2 space-y-1 text-xs leading-relaxed text-ink">
                  <p>Талия измеряется в самом узком месте без втягивания живота.</p>
                  <p>Бёдра измеряются горизонтально по самым выступающим точкам.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
