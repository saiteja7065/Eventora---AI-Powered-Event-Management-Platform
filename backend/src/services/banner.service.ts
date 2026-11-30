import { env } from '../config/env.js';

/**
 * AI banner generation with HuggingFace Stable Diffusion XL.
 * Optional: returns null when not configured or on any failure,
 * so event creation falls back to Unsplash images / manual upload.
 */

export interface GeneratedBanner {
    imageData: string; // base64-encoded PNG
    prompt: string;
    source: 'huggingface-sdxl';
}

const CACHE_TTL_MS = 60 * 60 * 1000;

// Set when HuggingFace reports the account can't run inference (no credits / bad key),
// so later requests don't wait several seconds for a guaranteed failure.
let disabledReason: string | null = null;
const cache = new Map<string, { data: GeneratedBanner; timestamp: number }>();

export async function generateEventBanner(
    title: string,
    description: string,
    keywords: string[]
): Promise<GeneratedBanner | null> {
    if (!env.huggingfaceApiKey || disabledReason) {
        return null;
    }

    const cacheKey = title.toLowerCase().trim();
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.data;
    }

    const prompt = `Professional event banner for "${title}". ${description.substring(0, 100)}. Modern, vibrant, high-quality digital art, ${keywords.slice(0, 3).join(', ')}, landscape orientation, no text`;

    try {
        const { HfInference } = await import('@huggingface/inference');
        const hf = new HfInference(env.huggingfaceApiKey);

        // The SDK types say string, but at runtime this resolves to a Blob
        const response: unknown = await hf.textToImage({
            model: 'stabilityai/stable-diffusion-xl-base-1.0',
            inputs: prompt,
            parameters: {
                negative_prompt: 'text, words, letters, watermark, low quality, blurry',
                num_inference_steps: 30,
                guidance_scale: 7.5,
            },
        });

        let buffer: Buffer;
        if (response instanceof Uint8Array) {
            buffer = Buffer.from(response);
        } else if (response && typeof response === 'object' && 'arrayBuffer' in response) {
            buffer = Buffer.from(await (response as Blob).arrayBuffer());
        } else {
            throw new Error('Unexpected response type from HuggingFace API');
        }

        const result: GeneratedBanner = {
            imageData: buffer.toString('base64'),
            prompt,
            source: 'huggingface-sdxl',
        };
        cache.set(cacheKey, { data: result, timestamp: Date.now() });
        return result;
    } catch (error: any) {
        const message: string = error?.message ?? String(error);
        if (/credits|subscribe to PRO|unauthorized|invalid.*token|401|402/i.test(message)) {
            disabledReason = message;
            console.warn('⚠️ HuggingFace banners disabled until restart:', message);
        } else {
            console.error('⚠️ HuggingFace banner generation failed:', message);
        }
        return null;
    }
}
