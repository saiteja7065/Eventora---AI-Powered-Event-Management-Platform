import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * Loads backend/.env and exposes typed config.
 *
 * Every module reads configuration from here instead of process.env, which
 * guarantees .env is loaded before any value is read (ES module imports are
 * evaluated before the importing file's own code runs).
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function required(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable: ${name} (see backend/.env.example)`);
    }
    return value;
}

export const env = {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    isDev: (process.env.NODE_ENV || 'development') === 'development',
    /** First FRONTEND_URL entry: used for links in emails */
    frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim(),
    /** All allowed browser origins (FRONTEND_URL may be a comma-separated list) */
    frontendOrigins: (process.env.FRONTEND_URL || 'http://localhost:3000')
        .split(',')
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean),
    /** Supabase Storage bucket for uploaded event images */
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'event-images',

    supabaseUrl: required('SUPABASE_URL'),
    supabaseServiceKey: required('SUPABASE_SERVICE_KEY'),

    groqApiKey: process.env.GROQ_API_KEY,
    groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    huggingfaceApiKey: process.env.HUGGINGFACE_API_KEY,
    unsplashAccessKey: process.env.UNSPLASH_ACCESS_KEY,

    resendApiKey: process.env.RESEND_API_KEY,
    fromEmail: process.env.FROM_EMAIL || 'onboarding@resend.dev',
    fromName: process.env.FROM_NAME || 'Eventora Events',
} as const;
