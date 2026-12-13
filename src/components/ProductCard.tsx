import { Link } from 'react-router-dom';
import type { ProductItem } from '../types/store.ts';
import { EditorialImage } from './EditorialImage.tsx';

export function formatMoney(amount: string | number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || amount === '') return '';
  const num = typeof amount === 'number' ? amount : Number.parseFloat(amount);
  if (!Number.isFinite(num)) return '';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

interface ProductCardProps {
  product: ProductItem;
}

export function ProductCard({ product }: ProductCardProps) {
  const formattedPrice = formatMoney(product.price, product.currency);
  const formattedOriginal =
    product.originalPrice &&
    Number.parseFloat(product.originalPrice) > Number.parseFloat(product.price)
      ? formatMoney(product.originalPrice, product.currency)
      : null;

  return (
    <Link
      to={`/product/${product.slug}`}
      className="group block bg-white border border-[#AE8220]/20 rounded-[24px] overflow-hidden shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AE8220]"
    >
      <div className="aspect-[4/3] w-full overflow-hidden bg-[#F4EDE0]">
        <EditorialImage
          src={product.primaryImage}
          alt={product.title}
          className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
        />
      </div>

      <div className="p-6 flex flex-col gap-2.5">
        <h3 className="text-xl leading-snug font-bold text-[#AE8220] line-clamp-2 min-h-[3.2rem]">
          {product.title}
        </h3>

        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="tabular-nums text-base font-bold text-[#2B2721]">
            {formattedPrice}
          </span>
          {formattedOriginal && (
            <span className="tabular-nums text-xs text-[#5C5549] line-through">
              {formattedOriginal}
            </span>
          )}
          {product.discountPercent && product.discountPercent > 0 && (
            <span className="tabular-nums text-xs font-bold text-[#AE8220]">
              · Save {product.discountPercent}%
            </span>
          )}
        </div>

        <div className="pt-2">
          <span className="inline-flex items-center justify-center px-5 py-2 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px] group-hover:bg-[#966E18] transition-colors">
            View Object
          </span>
        </div>
      </div>
    </Link>
  );
}
