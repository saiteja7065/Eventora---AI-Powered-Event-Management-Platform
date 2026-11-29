import { Router } from 'express';
import { generateEvent } from '../controllers/ai.controller';
import { authenticateUser } from '../middleware/auth.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

/**
 * AI Routes — /api/ai/*
 * Require login and are rate limited, since every call spends API quota.
 */

// POST /api/ai/generate-event - Generate event details from a prompt
router.post('/generate-event', authenticateUser, rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }), generateEvent);

export default router;
