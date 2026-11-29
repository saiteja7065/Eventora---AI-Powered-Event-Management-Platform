import { CATEGORIES, getCategoryLabel, type CategoryId } from '@eventora/shared';

export { CATEGORIES, getCategoryLabel };
export type { CategoryId };

/** Badge gradient for each category (Tailwind classes). */
export const CATEGORY_COLORS: Record<CategoryId, string> = {
    technology: 'from-blue-500 to-cyan-500',
    business: 'from-purple-500 to-pink-500',
    'arts-culture': 'from-orange-500 to-red-500',
    'sports-fitness': 'from-green-500 to-emerald-500',
    'food-drink': 'from-amber-500 to-yellow-500',
    music: 'from-pink-500 to-rose-500',
    education: 'from-indigo-500 to-blue-500',
    'health-wellness': 'from-teal-500 to-cyan-500',
    entertainment: 'from-violet-500 to-purple-500',
    networking: 'from-blue-600 to-indigo-600',
    charity: 'from-rose-500 to-pink-500',
    lifestyle: 'from-red-500 to-pink-500',
};

export function getCategoryColor(id: string): string {
    return CATEGORY_COLORS[id as CategoryId] ?? 'from-gray-500 to-gray-600';
}
