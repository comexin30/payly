import { z } from 'zod';
import { PRODUCT_CATEGORIES } from '@/lib/catalog';
import { isOwnStorageUrl } from '@/lib/storageUrl';

export const productVariantAdminSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(100),
  short_description: z.string().max(200).default(''),
  description: z.string().max(4000).default(''),
  duration: z.string().trim().min(1).max(60),
  price_egp: z.number().min(1, 'Option price must be at least 1 EGP'),
  fulfillment_time: z.string().trim().min(1).max(120),
  what_you_receive: z.string().max(2000).default(''),
  conditions: z.string().max(2000).nullable().optional(),
  name_ar: z.string().max(120).nullable().optional(),
  short_description_ar: z.string().max(240).nullable().optional(),
  description_ar: z.string().max(4000).nullable().optional(),
  duration_ar: z.string().max(80).nullable().optional(),
  fulfillment_time_ar: z.string().max(160).nullable().optional(),
  what_you_receive_ar: z.string().max(2000).nullable().optional(),
  conditions_ar: z.string().max(2000).nullable().optional(),
  active: z.boolean().default(true),
  display_position: z.number().int().min(0).max(100000).default(0),
});

export const productAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens only.'),
  short_description: z.string().trim().min(2).max(200),
  description: z.string().max(4000).default(''),
  duration: z.string().trim().min(1).max(60),
  // Always retain a positive standalone/base price. When active variants
  // exist, the public catalog price is derived from their minimum instead.
  price_egp: z.number().min(1, 'Base price must be at least 1 EGP'),
  image_url: z.string().url().nullable().optional().refine((url) => !url || isOwnStorageUrl(url, 'product-images'), {
    message: 'Image must be uploaded via the product image uploader.',
  }),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  category: z.enum(PRODUCT_CATEGORIES).default('Others'),
  fulfillment_time: z.string().trim().min(1).max(120),
  what_you_receive: z.string().max(2000).default(''),
  conditions: z.string().max(2000).nullable().optional(),
  name_ar: z.string().max(140).nullable().optional(),
  short_description_ar: z.string().max(240).nullable().optional(),
  description_ar: z.string().max(4000).nullable().optional(),
  duration_ar: z.string().max(80).nullable().optional(),
  fulfillment_time_ar: z.string().max(160).nullable().optional(),
  what_you_receive_ar: z.string().max(2000).nullable().optional(),
  conditions_ar: z.string().max(2000).nullable().optional(),
  max_quantity: z.number().int().min(1).max(1000).default(10),
  account_fulfillment_type: z.enum(['both', 'new_only', 'existing_only']).default('both'),
  display_position: z.number().int().min(0).max(100000).default(0),
  variants: z.array(productVariantAdminSchema).max(50).default([]),
});

export const productAdminUpdateSchema = productAdminSchema.partial();
export type ProductAdminInput = z.infer<typeof productAdminSchema>;
