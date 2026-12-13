import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface ProductVariantGroup {
  name: string;
  options: string[];
}

export interface SocialLinks {
  instagram?: string;
  pinterest?: string;
  twitter?: string;
  email?: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('viewer'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  aliexpressProductId: text('aliexpress_product_id'),
  sourceUrl: text('source_url').notNull().default(''),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  specifications: jsonb('specifications')
    .$type<ProductSpecification[]>()
    .notNull()
    .default([]),
  variants: jsonb('variants')
    .$type<ProductVariantGroup[]>()
    .notNull()
    .default([]),
  videoUrl: text('video_url').notNull().default(''),
  price: numeric('price', { precision: 12, scale: 2 }).notNull().default('0.00'),
  originalPrice: numeric('original_price', { precision: 12, scale: 2 }),
  discountPercent: integer('discount_percent'),
  currency: text('currency').notNull().default('USD'),
  rating: numeric('rating', { precision: 3, scale: 2 }),
  orderCount: integer('order_count'),
  affiliateUrl: text('affiliate_url').notNull(),
  status: text('status').notNull().default('draft'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isAvailable: boolean('is_available').notNull().default(true),
  lockedFields: jsonb('locked_fields').$type<string[]>().notNull().default([]),
  priceUpdatedAt: timestamp('price_updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isPrimary: boolean('is_primary').notNull().default(false),
});

export const clicks = pgTable('clicks', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  referrer: text('referrer').notNull().default(''),
  deviceType: text('device_type').notNull().default('desktop'),
  clickedAt: timestamp('clicked_at').defaultNow().notNull(),
});

export const subscribers = pgTable('subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  subscribedAt: timestamp('subscribed_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  siteName: text('site_name').notNull().default('OQVELLA'),
  logoUrl: text('logo_url').notNull().default(''),
  announcementText: text('announcement_text')
    .notNull()
    .default('CURATED OBJECTS FOR QUIET STUDY & THOUGHTFUL LIVING — EXPLORE THE ARCHIVE'),
  announcementEnabled: boolean('announcement_enabled').notNull().default(true),
  heroTitle: text('hero_title').notNull().default('Objects of Quiet Permanence'),
  heroSubtitle: text('hero_subtitle')
    .notNull()
    .default(
      'An editorial curation of writing instruments, brass study lamps, hand-stitched folios, and timeless analog companions.',
    ),
  heroImageUrl: text('hero_image_url').notNull().default(''),
  heroCtaText: text('hero_cta_text').notNull().default('SHOP NOW!'),
  heroCtaLink: text('hero_cta_link').notNull().default('/catalog'),
  socialLinks: jsonb('social_links').$type<SocialLinks>().notNull().default({}),
  aliexpressTrackingId: text('aliexpress_tracking_id').notNull().default(''),
  targetCurrency: text('target_currency').notNull().default('USD'),
  targetLanguage: text('target_language').notNull().default('EN'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productsRelations = relations(products, ({ many }) => ({
  images: many(productImages),
  clicks: many(clicks),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const clicksRelations = relations(clicks, ({ one }) => ({
  product: one(products, {
    fields: [clicks.productId],
    references: [products.id],
  }),
}));

export const rateEvents = pgTable(
  'rate_events',
  {
    id: serial('id').primaryKey(),
    bucket: text('bucket').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('rate_events_bucket_idx').on(t.bucket, t.createdAt)],
);
