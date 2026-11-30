import axios from 'axios';
import { env } from '../config/env.js';

/**
 * Unsplash image search for event cover photos.
 * Returns an empty list when unavailable — the UI then offers a manual upload.
 */

const UNSPLASH_API_URL = 'https://api.unsplash.com';

export interface UnsplashImage {
    id: string;
    url: string;
    thumb: string;
    photographer: string;
    photographerUrl: string;
    alt: string;
    downloadUrl: string;
}

export async function searchEventImages(keywords: string[], count = 5): Promise<UnsplashImage[]> {
    if (!env.unsplashAccessKey) {
        console.warn('⚠️ UNSPLASH_ACCESS_KEY not set, skipping image search');
        return [];
    }

    const query = keywords.slice(0, 4).join(' ');

    try {
        const response = await axios.get(`${UNSPLASH_API_URL}/search/photos`, {
            params: {
                query,
                per_page: count,
                orientation: 'landscape',
                content_filter: 'high',
            },
            headers: { Authorization: `Client-ID ${env.unsplashAccessKey}` },
            timeout: 5000,
        });

        return response.data.results.map((photo: any) => ({
            id: photo.id,
            url: photo.urls.regular,
            thumb: photo.urls.small,
            photographer: photo.user.name,
            photographerUrl: photo.user.links.html,
            alt: photo.alt_description || `Event image related to ${query}`,
            downloadUrl: photo.links.download_location,
        }));
    } catch (error: any) {
        console.error('❌ Unsplash API error:', error?.response?.status ?? error?.message);
        return [];
    }
}

/** Unsplash API guidelines require pinging download_location when a photo is used. */
export async function trackImageDownload(downloadUrl: string): Promise<void> {
    if (!downloadUrl || !env.unsplashAccessKey) return;
    try {
        await axios.get(downloadUrl, {
            headers: { Authorization: `Client-ID ${env.unsplashAccessKey}` },
            timeout: 5000,
        });
    } catch {
        console.warn('⚠️ Failed to track Unsplash image download');
    }
}
