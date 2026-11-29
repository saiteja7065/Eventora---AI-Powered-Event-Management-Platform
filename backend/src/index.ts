// Must be the first import: loads backend/.env before anything reads config
import { env } from './config/env';

import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import aiRoutes from './routes/ai.routes';
import eventsRoutes from './routes/events.routes';
import userPreferencesRoutes from './routes/userPreferences.routes';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(cors({ origin: env.frontendUrl, credentials: true }));
app.use(express.json({ limit: '10mb' })); // AI banners are sent as base64
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Uploaded event images (multer writes to uploads/events)
const uploadsDir = path.resolve(__dirname, '../uploads');
fs.mkdirSync(path.join(uploadsDir, 'events'), { recursive: true });
app.use('/uploads', express.static(uploadsDir));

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

app.listen(env.port, () => {
    console.log(`🚀 Eventora API running on port ${env.port} (${env.nodeEnv})`);
    console.log(`🔗 Frontend: ${env.frontendUrl}`);
    console.log(`🤖 AI: Groq (${env.groqModel})${env.groqApiKey ? '' : ' — GROQ_API_KEY missing, AI generation disabled'}`);
});
