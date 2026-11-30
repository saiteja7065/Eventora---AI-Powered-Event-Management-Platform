/**
 * One-off migration: convert existing events' categories (e.g. "Technology",
 * "Conference") and users' interests to the canonical ids from @eventora/shared,
 * so they match the discovery filters.
 *
 * Usage:  npm run db:normalize-categories --workspace=backend            (dry run)
 *         npm run db:normalize-categories --workspace=backend -- --apply (write changes)
 */
import { normalizeCategories } from '@eventora/shared';
import { prisma } from '../lib/prisma.js';

const apply = process.argv.includes('--apply');

function sameList(a: string[], b: string[]) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function main() {
    const events = await prisma.event.findMany({ select: { id: true, title: true, categories: true } });
    let eventChanges = 0;

    for (const event of events) {
        const normalized = normalizeCategories(event.categories);
        const next = normalized.length > 0 ? normalized : ['networking'];
        if (sameList(event.categories, next)) continue;

        eventChanges++;
        console.log(`Event "${event.title}": [${event.categories.join(', ')}] -> [${next.join(', ')}]`);
        if (apply) {
            await prisma.event.update({ where: { id: event.id }, data: { categories: next } });
        }
    }

    const prefs = await prisma.userPreferences.findMany({ select: { userId: true, interests: true } });
    let prefChanges = 0;

    for (const pref of prefs) {
        const next = normalizeCategories(pref.interests);
        if (sameList(pref.interests, next)) continue;

        prefChanges++;
        console.log(`User ${pref.userId}: [${pref.interests.join(', ')}] -> [${next.join(', ')}]`);
        if (apply) {
            await prisma.userPreferences.update({ where: { userId: pref.userId }, data: { interests: next } });
        }
    }

    console.log(`\n${eventChanges} event(s) and ${prefChanges} preference row(s) ${apply ? 'updated' : 'would change (dry run — pass --apply to write)'}.`);
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
