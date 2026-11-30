// Must be the first import: loads backend/.env (locally) before anything reads config
import { env } from './config/env.js';

import express from 'express';
import cors from 'cors';
import multer from 'multer';
import aiRoutes from './routes/ai.routes.js';
import eventsRoutes from './routes/events.routes.js';
import userPreferencesRoutes from './routes/userPreferences.routes.js';

/** The Express app. Started by index.ts locally; imported directly by Vercel. */
const app = express();

// Behind Vercel's / any host's proxy: use the real client IP (rate limiting)
app.set('trust proxy', 1);

app.use(cors({
    origin(origin, callback) {
        // Non-browser requests (curl, server-side) have no Origin header
        if (!origin || env.frontendOrigins.includes(origin)) return callback(null, true);
        callback(null, false);
    },
    credentials: true,
}));
app.use(express.json({ limit: '10mb' })); // AI banners are sent as base64
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.get('/', (_req, res) => {
    res.json({ status: 'ok', message: 'Eventora API' });
});

app.get('/health', (_req, res) => {
    res.json({ status: 'ok', message: 'Eventora API is running' });
});

app.use('/api/ai', aiRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/user', userPreferencesRoutes);

// Unknown routes
app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Not found' });
});

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
        const message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be smaller than 5MB' : err.message;
        return res.status(400).json({ success: false, error: message });
    }
    if (err?.message?.startsWith('Invalid file type')) {
        return res.status(400).json({ success: false, error: err.message });
    }

    console.error(err);
    res.status(500).json({
        success: false,
        error: 'Internal Server Error',
        message: env.isDev ? err?.message : undefined,
    });
});

export default app;
