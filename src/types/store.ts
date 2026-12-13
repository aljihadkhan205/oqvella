export interface ProductSpecification {
  label: string;
  value: string;
}

export interface ProductVariantGroup {
  name: string;
  options: string[];
}

export interface ProductImage {
  id: number;
  productId: number;
  url: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductItem {
  id: number;
  slug: string;
  aliexpressProductId: string | null;
  sourceUrl: string;
  title: string;
  description: string;
  specifications: ProductSpecification[];
  variants: ProductVariantGroup[];
  videoUrl: string;
  price: string;
  originalPrice: string | null;
  discountPercent: number | null;
  currency: string;
  rating: string | null;
  orderCount: number | null;
  affiliateUrl: string;
  status: 'draft' | 'published';
  isFeatured: boolean;
  isAvailable: boolean;
  lockedFields: string[];
  priceUpdatedAt: string;
  createdAt: string;
  updatedAt: string;
  images: ProductImage[];
  primaryImage: string;
  clickCount?: number;
}

export interface StoreSettings {
  siteName: string;
  logoUrl: string;
  announcementText: string;
  announcementEnabled: boolean;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  heroCtaText: string;
  heroCtaLink: string;
  socialLinks: {
    instagram?: string;
    pinterest?: string;
    twitter?: string;
    email?: string;
  };
  aliexpressTrackingId?: string;
  targetCurrency: string;
  targetLanguage: string;
}

export interface AdminMessageItem {
  id: number;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

export interface AdminSubscriberItem {
  id: number;
  email: string;
  subscribedAt: string;
}
