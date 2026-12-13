import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import type { ProductItem, StoreSettings } from '../types/store.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { SeoHead } from '../components/SeoHead.tsx';

interface CatalogPageProps {
  settings: StoreSettings | null;
}

export function CatalogPage({ settings }: CatalogPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const sort = searchParams.get('sort') || 'newest';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const queryText = searchParams.get('q') || '';

  const [searchInput, setSearchInput] = useState(queryText);
  const [minInput, setMinInput] = useState(minPrice);
  const [maxInput, setMaxInput] = useState(maxPrice);

  const [items, setItems] = useState<ProductItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSearchInput(queryText);
  }, [queryText]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const qs = new URLSearchParams();
    if (queryText) qs.set('q', queryText);
    if (sort) qs.set('sort', sort);
    if (minPrice) qs.set('minPrice', minPrice);
    if (maxPrice) qs.set('maxPrice', maxPrice);
    qs.set('page', String(page));
    qs.set('limit', '9');

    fetch(`/api/storefront/products?${qs.toString()}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Unable to load catalog');
        return r.json() as Promise<{
          items: ProductItem[];
          total: number;
          page: number;
          totalPages: number;
        }>;
      })
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setTotal(data.total);
        setTotalPages(data.totalPages);
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queryText, sort, minPrice, maxPrice, page]);

  const updateParams = (updates: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in updates)) {
      next.set('page', '1');
    }
    setSearchParams(next);
  };

  const handleFilterSubmit = (e: FormEvent) => {
    e.preventDefault();
    updateParams({
      q: searchInput.trim(),
      minPrice: minInput.trim(),
      maxPrice: maxInput.trim(),
    });
  };

  const siteName = settings?.siteName || 'OQVELLA';
  const pageHeading = queryText ? `Catalog: “${queryText}”` : 'Catalog';

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12">
      <SeoHead
        title={`${pageHeading} — ${siteName}`}
        description={`Browse and search all curated products on ${siteName}.`}
      />

      {/* Header */}
      <div className="pb-8 border-b border-[#AE8220]/20 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl sm:text-5xl font-bold text-[#AE8220]">{pageHeading}</h1>
          <p className="text-sm sm:text-base text-[#2B2721] mt-2">
            Explore all curated instruments, desk companions, and lighting.
          </p>
        </div>
        <p className="tabular-nums text-sm text-[#5C5549]">
          {total} {total === 1 ? 'object' : 'objects'}
        </p>
      </div>

      {/* Search, Price Filter & Sort */}
      <form
        onSubmit={handleFilterSubmit}
        className="py-6 border-b border-[#AE8220]/15 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#AE8220] absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search products..."
              className="pl-9 pr-3 py-2 bg-white border border-[#AE8220]/30 rounded-[8px] text-sm text-[#2B2721] placeholder:text-[#5C5549] focus:outline-none focus:border-[#AE8220] w-56"
            />
          </div>

          <div className="flex items-center gap-2 text-sm text-[#2B2721]">
            <SlidersHorizontal className="w-4 h-4 text-[#AE8220]" />
            <input
              type="number"
              min="0"
              step="1"
              value={minInput}
              onChange={(e) => setMinInput(e.target.value)}
              placeholder="Min $"
              className="w-20 px-2.5 py-2 bg-white border border-[#AE8220]/30 rounded-[8px] text-sm tabular-nums text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
            />
            <span>—</span>
            <input
              type="number"
              min="0"
              step="1"
              value={maxInput}
              onChange={(e) => setMaxInput(e.target.value)}
              placeholder="Max $"
              className="w-20 px-2.5 py-2 bg-white border border-[#AE8220]/30 rounded-[8px] text-sm tabular-nums text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px] hover:bg-[#966E18] transition-colors"
            >
              Filter
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="catalog-sort" className="text-sm text-[#5C5549]">
            Sort by
          </label>
          <select
            id="catalog-sort"
            value={sort}
            onChange={(e) => updateParams({ sort: e.target.value })}
            className="px-3 py-2 bg-white border border-[#AE8220]/30 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
          >
            <option value="newest">Newest</option>
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </form>

      {/* Product Grid */}
      <div className="pt-8">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-96 bg-white border border-[#AE8220]/15 rounded-[24px] animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center bg-white border border-[#AE8220]/20 rounded-[24px] px-6 space-y-3 shadow-sm">
            {queryText || minPrice || maxPrice ? (
              <>
                <h2 className="text-2xl font-bold text-[#AE8220]">No matching objects</h2>
                <p className="text-sm text-[#2B2721]">
                  Try widening your price range or clearing your search keywords.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setMinInput('');
                    setMaxInput('');
                    setSearchParams({});
                  }}
                  className="mt-3 px-6 py-2.5 text-sm bg-[#AE8220] text-[#FBF7EF] font-bold rounded-[8px]"
                >
                  Reset Filters
                </button>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-[#AE8220]">Catalog Is Empty</h2>
                <p className="text-sm text-[#2B2721] max-w-md mx-auto">
                  No products have been published yet. New curated objects will appear here once
                  added.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {items.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-12 flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => updateParams({ page: String(page - 1) })}
            className="px-5 py-2 text-sm bg-white border border-[#AE8220]/30 rounded-[8px] text-[#2B2721] disabled:opacity-40 hover:border-[#AE8220] transition-colors"
          >
            Previous
          </button>
          <span className="tabular-nums text-sm text-[#5C5549]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => updateParams({ page: String(page + 1) })}
            className="px-5 py-2 text-sm bg-white border border-[#AE8220]/30 rounded-[8px] text-[#2B2721] disabled:opacity-40 hover:border-[#AE8220] transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
