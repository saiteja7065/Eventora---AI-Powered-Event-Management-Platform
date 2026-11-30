import app from './app.js';
import { env } from './config/env.js';

/**
 * Entry point.
 * - On Vercel, the default export is served as a Vercel Function (no listen()).
 * - Locally (npm run dev / npm start), it runs as a normal HTTP server.
 */
export default app;

if (!process.env.VERCEL) {
    app.listen(env.port, () => {
        console.log(`🚀 Eventora API running on port ${env.port} (${env.nodeEnv})`);
        console.log(`🔗 Frontend: ${env.frontendOrigins.join(', ')}`);
        console.log(`🤖 AI: Groq (${env.groqModel})${env.groqApiKey ? '' : ' — GROQ_API_KEY missing, AI generation disabled'}`);
    });
}
