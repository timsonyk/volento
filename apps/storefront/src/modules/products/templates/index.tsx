import React, { Suspense } from "react"

import { HttpTypes } from "@medusajs/types"
import Breadcrumbs from "@modules/products/components/breadcrumbs"
import ВИзбранное from "@modules/products/components/v-izbrannoe"
import ColorSelect from "@modules/products/components/color-select"
import ImageGallery from "@modules/products/components/image-gallery"
import ProductActions from "@modules/products/components/product-actions"
import ProductTabs from "@modules/products/components/product-tabs"
import RelatedProducts from "@modules/products/components/related-products"
import ProductInfo, { stripColor } from "@modules/products/templates/product-info"
import SkeletonRelatedProducts from "@modules/skeletons/templates/skeleton-related-products"
import { notFound } from "next/navigation"

type ProductTemplateProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  countryCode: string
  images: HttpTypes.StoreProductImage[]
  /** таблица мерок отдельно от фотографий (lib/util/tablica-mer.ts) */
  таблицы?: string[]
}

/**
 * Карточка товара.
 *
 * На телефоне всё идёт сверху вниз: крошки, листалка фотографий, название,
 * цена, описание, цвет, размеры, кнопка. Фотографии во всю ширину, поэтому
 * поля даёт не общий контейнер, а сами блоки.
 *
 * На компьютере два столбца с независимой прокруткой: слева фотографии,
 * справа сведения. Когда курсор над фотографиями — листаются только они,
 * правая часть стоит на месте; когда курсор справа — листаются сведения
 * (размеры, описание, уход), а фото остаётся на месте. Когда столбец
 * докручен до конца, прокрутка естественно уходит вниз к похожим товарам.
 *
 * Ширина фотографий следует из высоты окна: снимок целиком помещается в
 * экран (image-gallery). Раньше было 38 % ширины, и на широком мониторе
 * кадр 2:3 выходил выше экрана.
 */
const ProductTemplate: React.FC<ProductTemplateProps> = ({
  product,
  region,
  countryCode,
  images,
  таблицы = [],
}) => {
  if (!product || !product.id) {
    return notFound()
  }

  const color = product.metadata?.color as string | undefined

  const сведения = (
    <>
      <ProductInfo product={product} />
      <Suspense fallback={null}>
        <ColorSelect product={product} countryCode={countryCode} />
      </Suspense>
      {/* Кнопки рисуем сразу из товара, который страница уже получила.
          Раньше здесь был второй запрос того же товара (по id) и заглушка
          с выключенными кнопками, пока он идёт: лишняя секунда ожидания и
          миг, когда на странице две кнопки «В корзину». */}
      <ProductActions product={product} region={region} таблицы={таблицы} />
      <ВИзбранное
        вещь={{
          handle: product.handle ?? "",
          title: product.title,
          thumbnail: product.thumbnail,
        }}
      />
      <ProductTabs product={product} />
    </>
  )

  return (
    <>
      <div data-testid="product-container">
        <div className="px-4 py-4 small:px-[50px] small:py-6">
          <Breadcrumbs
            product={product}
            название={stripColor(product.title, color)}
          />
        </div>

        <div className="small:flex small:items-start small:pb-16">
          <div
            className="no-scrollbar small:h-[calc(100vh-12rem)] small:min-h-[420px] small:shrink-0 small:overflow-y-auto small:pl-[50px]"
            data-testid="product-gallery-scroll"
          >
            <ImageGallery images={images} />
          </div>

          <div
            className="no-scrollbar px-4 pb-12 pt-8 small:h-[calc(100vh-12rem)] small:min-h-[420px] small:flex-1 small:overflow-y-auto small:pb-6 small:pl-[7%] small:pr-[50px] small:pt-0"
            data-testid="product-info-scroll"
          >
            <div className="flex flex-col gap-y-6 small:max-w-[560px]">
              {сведения}
            </div>
          </div>
        </div>
      </div>

      <div
        className="content-container my-16 small:my-24"
        data-testid="related-products-container"
      >
        <Suspense fallback={<SkeletonRelatedProducts />}>
          <RelatedProducts product={product} countryCode={countryCode} />
        </Suspense>
      </div>
    </>
  )
}

export default ProductTemplate
