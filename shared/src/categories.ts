/**
 * Single source of truth for event categories.
 * Used by the AI generator, onboarding, discovery filters and event forms,
 * so that a category stored on an event always matches the filters users pick.
 */

export const CATEGORIES = [
    { id: 'technology', label: 'Technology' },
    { id: 'business', label: 'Business' },
    { id: 'arts-culture', label: 'Arts & Culture' },
    { id: 'sports-fitness', label: 'Sports & Fitness' },
    { id: 'food-drink', label: 'Food & Drink' },
    { id: 'music', label: 'Music' },
    { id: 'education', label: 'Education' },
    { id: 'health-wellness', label: 'Health & Wellness' },
    { id: 'entertainment', label: 'Entertainment' },
    { id: 'networking', label: 'Networking' },
    { id: 'charity', label: 'Charity' },
    { id: 'lifestyle', label: 'Lifestyle' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];

const CATEGORY_ID_SET = new Set<string>(CATEGORY_IDS);

/**
 * Common free-text / legacy names mapped onto a canonical category id.
 * Covers labels the AI used to return ("Technology", "Conference", ...)
 * and older manually typed categories.
 */
const ALIASES: Record<string, CategoryId> = {
    tech: 'technology',
    ai: 'technology',
    software: 'technology',
    'web development': 'technology',
    startup: 'business',
    startups: 'business',
    entrepreneurship: 'business',
    finance: 'business',
    marketing: 'business',
    conference: 'business',
    arts: 'arts-culture',
    art: 'arts-culture',
    culture: 'arts-culture',
    'arts & culture': 'arts-culture',
    theatre: 'arts-culture',
    theater: 'arts-culture',
    sports: 'sports-fitness',
    sport: 'sports-fitness',
    fitness: 'sports-fitness',
    running: 'sports-fitness',
    marathon: 'sports-fitness',
    food: 'food-drink',
    drink: 'food-drink',
    drinks: 'food-drink',
    cooking: 'food-drink',
    'food & drink': 'food-drink',
    concert: 'music',
    festival: 'music',
    workshop: 'education',
    learning: 'education',
    training: 'education',
    health: 'health-wellness',
    wellness: 'health-wellness',
    yoga: 'health-wellness',
    meditation: 'health-wellness',
    'health & wellness': 'health-wellness',
    comedy: 'entertainment',
    film: 'entertainment',
    movies: 'entertainment',
    gaming: 'entertainment',
    meetup: 'networking',
    community: 'networking',
    social: 'networking',
    nonprofit: 'charity',
    fundraiser: 'charity',
    volunteering: 'charity',
    fashion: 'lifestyle',
    travel: 'lifestyle',
};

/**
 * Convert any category string (id, label, alias, any casing) into a
 * canonical category id, or null if it can't be mapped.
 */
export function normalizeCategory(value: string): CategoryId | null {
    const raw = value.trim().toLowerCase();
    if (!raw) return null;
    if (CATEGORY_ID_SET.has(raw)) return raw as CategoryId;

    const byLabel = CATEGORIES.find((c) => c.label.toLowerCase() === raw);
    if (byLabel) return byLabel.id;

    const slug = raw.replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (CATEGORY_ID_SET.has(slug)) return slug as CategoryId;

    return ALIASES[raw] ?? null;
}

/** Normalize a list of categories, dropping unknowns and duplicates. */
export function normalizeCategories(values: readonly string[]): CategoryId[] {
    const result: CategoryId[] = [];
    for (const value of values) {
        const id = normalizeCategory(value);
        if (id && !result.includes(id)) result.push(id);
    }
    return result;
}

/** Human-readable label for a category id (falls back to the raw value). */
export function getCategoryLabel(id: string): string {
    return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}
