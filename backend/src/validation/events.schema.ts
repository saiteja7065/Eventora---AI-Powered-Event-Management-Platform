import { z } from 'zod';
import { CATEGORY_IDS, normalizeCategories } from '@eventora/shared';

/**
 * Request validation for event endpoints.
 * Only fields listed here can ever reach the database.
 */

const locationTypeSchema = z.enum(['physical', 'virtual', 'hybrid']);

const coverImageSchema = z.object({
    url: z.string().min(1),
    alt: z.string().max(500).default(''),
    photographer: z.string().max(200).optional(),
    photographerUrl: z.string().max(500).optional(),
    /** Unsplash download_location; must point at api.unsplash.com (we call it with our key) */
    downloadUrl: z
        .string()
        .url()
        .refine((u) => u.startsWith('https://api.unsplash.com/'), 'Invalid Unsplash download URL')
        .optional(),
    source: z.enum(['unsplash', 'upload', 'huggingface-sdxl']),
});

/** Accepts ids, labels or aliases ("Technology"), stores canonical ids. */
const categoriesSchema = z
    .array(z.string())
    .transform((values) => normalizeCategories(values))
    .pipe(z.array(z.enum(CATEGORY_IDS)).min(1, 'Select at least one category').max(5, 'Select at most 5 categories'));

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();

const eventFields = z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
    categories: categoriesSchema,
    coverImage: coverImageSchema,
    locationType: locationTypeSchema.default('physical'),
    address: optionalText(500),
    city: z.string().trim().min(1, 'City is required').max(100),
    country: z.string().trim().min(1, 'Country is required').max(100),
    coordinates: z.object({ lat: z.number(), lng: z.number() }).optional().nullable(),
    virtualLink: optionalText(500),
    startTime: z.coerce.date({ invalid_type_error: 'Start time is invalid' }),
    endTime: z.coerce.date({ invalid_type_error: 'End time is invalid' }),
    timezone: z.string().max(64).default('Asia/Kolkata'),
    capacity: z.coerce.number().int().positive().max(1_000_000).optional().nullable(),
    ticketPrice: z.coerce.number().min(0).max(1_000_000).default(0),
});

export const createEventSchema = eventFields.refine((e) => e.endTime > e.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
});

/** Partial update — unknown keys (creatorId, id, ...) are rejected. */
export const updateEventSchema = eventFields
    .partial()
    .extend({ status: z.enum(['DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED']).optional() })
    .strict();

export const listEventsQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    categories: z
        .string()
        .optional()
        .transform((s) => (s ? normalizeCategories(s.split(',')) : undefined)),
    city: z.string().trim().max(100).optional(),
    country: z.string().trim().max(100).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    locationType: locationTypeSchema.optional(),
    sortBy: z.enum(['date', 'startTime', 'price', 'createdAt', 'popularity']).default('date'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const myEventsQuerySchema = z.object({
    status: z.enum(['all', 'DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED']).default('all'),
    sortBy: z.enum(['createdAt', 'startTime', 'title']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/** Turn a Zod error into a single readable message for the UI. */
export function formatZodError(error: z.ZodError): string {
    const issue = error.issues[0];
    if (!issue) return 'Invalid request';
    if (issue.code === 'unrecognized_keys') return `Field(s) not allowed: ${issue.keys.join(', ')}`;
    const field = issue.path.join('.');
    return field ? `${field}: ${issue.message}` : issue.message;
}
