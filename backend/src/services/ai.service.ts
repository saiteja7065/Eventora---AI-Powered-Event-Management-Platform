import Groq from 'groq-sdk';
import { z } from 'zod';
import { CATEGORIES, normalizeCategories, type CategoryId } from '@eventora/shared';
import { env } from '../config/env.js';

/**
 * AI event generation using Groq (OpenAI-compatible, very low latency).
 * Model is configurable with GROQ_MODEL; defaults to openai/gpt-oss-120b.
 */

export interface GeneratedEvent {
    title: string;
    description: string;
    categories: CategoryId[];
    suggestedLocation: {
        city: string;
        country: string;
        locationType: 'physical' | 'virtual' | 'hybrid';
    };
    suggestedDate: string;
    estimatedDuration: number;
    suggestedCapacity: number;
    keywords: string[];
}

/** Error with an HTTP status the controller can pass straight to the client. */
export class AIGenerationError extends Error {
    constructor(message: string, public status: number = 502) {
        super(message);
        this.name = 'AIGenerationError';
    }
}

const AI_TIMEOUT_MS = 10_000; // Requirement 8.2: generation within 10 seconds

// Loose schema: the model's JSON is coerced into shape rather than rejected outright
const aiResponseSchema = z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(5000),
    categories: z.array(z.string()).catch([]),
    suggestedLocation: z
        .object({
            city: z.string().trim().min(1).catch('Hyderabad'),
            country: z.string().trim().min(1).catch('India'),
            locationType: z.enum(['physical', 'virtual', 'hybrid']).catch('physical'),
        })
        .catch({ city: 'Hyderabad', country: 'India', locationType: 'physical' }),
    suggestedDate: z.string().optional().catch(undefined),
    estimatedDuration: z.coerce.number().positive().max(24 * 14).catch(3),
    suggestedCapacity: z.coerce.number().int().positive().max(1_000_000).catch(100),
    keywords: z.array(z.string()).catch([]),
});

// Small in-memory cache so repeated prompts don't spend quota
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;
const cache = new Map<string, { data: GeneratedEvent; timestamp: number }>();

let groqClient: Groq | null = null;
function getClient(): Groq {
    if (!env.groqApiKey) {
        throw new AIGenerationError('AI generation is not configured (GROQ_API_KEY missing). Use manual creation instead.', 503);
    }
    groqClient ??= new Groq({ apiKey: env.groqApiKey, timeout: AI_TIMEOUT_MS, maxRetries: 1 });
    return groqClient;
}

function buildSystemPrompt(): string {
    const today = new Date().toISOString().slice(0, 10);
    const categoryList = CATEGORIES.map((c) => `"${c.id}" (${c.label})`).join(', ');

    return `You are an expert event planner for Eventora, an event platform. Today is ${today}.
Given a short idea from an organizer, produce complete event details as a JSON object with exactly these keys:
{
  "title": string — catchy, professional, max 80 characters,
  "description": ONE string (120-200 words) with 2 short paragraphs separated by "\\n\\n" — never repeat the "description" key,
  "categories": array of 1-3 ids chosen ONLY from: ${categoryList},
  "suggestedLocation": { "city": string, "country": string, "locationType": "physical" | "virtual" | "hybrid" },
  "suggestedDate": ISO 8601 datetime with offset, in the future (default ~1 month from today, 10:00 local time),
  "estimatedDuration": number of hours,
  "suggestedCapacity": realistic integer attendee count,
  "keywords": array of 4-6 short visual keywords for finding a cover photo
}
Rules: use the city/country from the idea if given, otherwise default to Hyderabad, India (IST, +05:30).
Use "virtual" only if the idea is clearly online. Respond with the JSON object only.`;
}

/**
 * Some models split long text into duplicate keys ({"description": "p1", "description": "p2"}).
 * JSON.parse keeps only the last one, so join all values of that key first.
 */
export function mergeDuplicateStringKey(json: Record<string, unknown>, raw: string, key: string) {
    // Matches "key": "<JSON string>" including escaped quotes inside the value
    const pattern = new RegExp('"' + key + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"', 'g');
    const values = [...raw.matchAll(pattern)].map((m) => {
        try {
            return JSON.parse(`"${m[1]}"`) as string;
        } catch {
            return '';
        }
    }).map((v) => v.trim()).filter(Boolean);
    if (values.length > 1) json[key] = values.join('\n\n');
}

/** Returns the model's date if it's a valid future date, otherwise ~30 days from now at 10:00. */
function sanitizeDate(value: string | undefined): string {
    const parsed = value ? new Date(value) : null;
    if (parsed && !isNaN(parsed.getTime()) && parsed.getTime() > Date.now()) {
        return parsed.toISOString();
    }
    const fallback = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    fallback.setHours(10, 0, 0, 0);
    return fallback.toISOString();
}

export async function generateEventFromPrompt(userPrompt: string): Promise<GeneratedEvent> {
    const cacheKey = userPrompt.toLowerCase().trim();
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.data;
    }

    const client = getClient();
    let content: string | null | undefined;

    try {
        const completion = await client.chat.completions.create({
            model: env.groqModel,
            messages: [
                { role: 'system', content: buildSystemPrompt() },
                { role: 'user', content: userPrompt },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.7,
            // gpt-oss models reason before answering; keep it short for speed
            ...(env.groqModel.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' as const } : {}),
            max_tokens: 2500,
        });
        content = completion.choices[0]?.message?.content;
    } catch (error) {
        if (error instanceof Groq.APIConnectionTimeoutError) {
            throw new AIGenerationError('The AI took too long to respond. Please try again or create the event manually.', 504);
        }
        if (error instanceof Groq.AuthenticationError) {
            throw new AIGenerationError('AI service is misconfigured (invalid GROQ_API_KEY).', 503);
        }
        if (error instanceof Groq.RateLimitError) {
            throw new AIGenerationError('AI service is busy right now. Please wait a minute and try again.', 429);
        }
        console.error('❌ Groq API error:', error);
        throw new AIGenerationError('AI generation failed. Please try again or create the event manually.');
    }

    if (!content) {
        throw new AIGenerationError('AI returned an empty response. Please try again.');
    }

    let json: unknown;
    try {
        json = JSON.parse(content);
    } catch {
        console.error('❌ Groq returned invalid JSON:', content.slice(0, 300));
        throw new AIGenerationError('AI returned an invalid response. Please try again.');
    }

    if (json && typeof json === 'object') {
        mergeDuplicateStringKey(json as Record<string, unknown>, content, 'description');
    }

    const parsed = aiResponseSchema.safeParse(json);
    if (!parsed.success) {
        console.error('❌ Groq response missing required fields:', parsed.error.issues);
        throw new AIGenerationError('AI response was incomplete. Please try again.');
    }

    const ai = parsed.data;
    const categories = normalizeCategories(ai.categories).slice(0, 3);
    const keywords = ai.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 6);

    const result: GeneratedEvent = {
        title: ai.title,
        description: ai.description,
        categories: categories.length > 0 ? categories : ['networking'],
        suggestedLocation: ai.suggestedLocation,
        suggestedDate: sanitizeDate(ai.suggestedDate),
        estimatedDuration: ai.estimatedDuration,
        suggestedCapacity: ai.suggestedCapacity,
        keywords: keywords.length > 0 ? keywords : [ai.title],
    };

    if (cache.size >= CACHE_MAX_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(cacheKey, { data: result, timestamp: Date.now() });

    return result;
}
