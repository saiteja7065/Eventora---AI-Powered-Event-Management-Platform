import { randomUUID } from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { env } from '../config/env.js';

/**
 * Event images live in Supabase Storage (a public bucket), so uploads survive
 * redeploys and work on hosts with read-only or temporary file systems.
 */

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'] as const;
type AllowedType = (typeof ALLOWED)[number];
const EXTENSION: Record<AllowedType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

let bucketReady: Promise<void> | null = null;

/** Create the bucket on first use (idempotent across instances). */
function ensureBucket(): Promise<void> {
    bucketReady ??= (async () => {
        const { data } = await supabaseAdmin.storage.getBucket(env.storageBucket);
        if (data) return;
        const { error } = await supabaseAdmin.storage.createBucket(env.storageBucket, {
            public: true,
            fileSizeLimit: MAX_BYTES,
            allowedMimeTypes: [...ALLOWED],
        });
        if (error && !/already exists/i.test(error.message)) throw error;
    })().catch((error) => {
        bucketReady = null; // retry on the next upload
        throw error;
    });
    return bucketReady;
}

/** Detect the real image type from the file's first bytes (the browser's claim can be spoofed). */
export function sniffImageType(buffer: Buffer): AllowedType | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    return null;
}

export class UploadError extends Error {}

/** Store an event image and return its public URL. */
export async function storeEventImage(buffer: Buffer, userId: string): Promise<{ url: string; path: string; type: AllowedType }> {
    if (buffer.length > MAX_BYTES) throw new UploadError('Image must be smaller than 5MB');
    const type = sniffImageType(buffer);
    if (!type) throw new UploadError('Invalid file type. Only JPEG, PNG, and WebP images are allowed.');

    await ensureBucket();

    const path = `events/${userId}/${randomUUID()}.${EXTENSION[type]}`;
    const { error } = await supabaseAdmin.storage.from(env.storageBucket).upload(path, buffer, {
        contentType: type,
        cacheControl: '31536000', // file names are unique, so cache for a year
        upsert: false,
    });
    if (error) throw error;

    const { data } = supabaseAdmin.storage.from(env.storageBucket).getPublicUrl(path);
    return { url: data.publicUrl, path, type };
}

/** Path inside our bucket for a public URL we issued, or null for any other URL. */
function pathFromPublicUrl(url: string): string | null {
    const marker = `/storage/v1/object/public/${env.storageBucket}/`;
    const i = url.indexOf(marker);
    if (i === -1 || !url.startsWith(env.supabaseUrl)) return null;
    const path = decodeURIComponent(url.slice(i + marker.length).split('?')[0]);
    return path.startsWith('events/') && !path.includes('..') ? path : null;
}

/** Delete a stored event image (no-op for Unsplash/AI images or foreign URLs). */
export async function removeEventImage(url?: string | null): Promise<void> {
    const path = url ? pathFromPublicUrl(url) : null;
    if (!path) return;
    const { error } = await supabaseAdmin.storage.from(env.storageBucket).remove([path]);
    if (error) console.warn('⚠️ Could not delete stored image:', error.message);
}
