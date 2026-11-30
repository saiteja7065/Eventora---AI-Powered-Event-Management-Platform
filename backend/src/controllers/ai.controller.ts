import { Request, Response } from 'express';
import { z } from 'zod';
import { generateEventFromPrompt, AIGenerationError } from '../services/ai.service.js';
import { generateEventBanner } from '../services/banner.service.js';
import { searchEventImages } from '../services/unsplash.service.js';
import { formatZodError } from '../validation/events.schema.js';

const generateEventSchema = z.object({
    prompt: z
        .string({ required_error: 'Prompt is required' })
        .trim()
        .min(10, 'Prompt must be at least 10 characters long')
        .max(500, 'Prompt must be less than 500 characters'),
});

/**
 * POST /api/ai/generate-event
 * Generate event details, cover image options and (optionally) an AI banner from a prompt.
 */
export async function generateEvent(req: Request, res: Response) {
    const parsed = generateEventSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: formatZodError(parsed.error) });
    }

    try {
        const eventDetails = await generateEventFromPrompt(parsed.data.prompt);

        // Image search and banner generation are independent and both optional
        const [coverImages, aiGeneratedBanner] = await Promise.all([
            searchEventImages(eventDetails.keywords, 5),
            generateEventBanner(eventDetails.title, eventDetails.description, eventDetails.keywords),
        ]);

        res.json({
            success: true,
            data: {
                ...eventDetails,
                coverImages,
                ...(aiGeneratedBanner ? { aiGeneratedBanner } : {}),
            },
        });
    } catch (error) {
        if (error instanceof AIGenerationError) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        console.error('❌ Error generating event:', error);
        res.status(500).json({ success: false, error: 'Failed to generate event' });
    }
}
