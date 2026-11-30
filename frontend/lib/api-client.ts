/**
 * API Client for Eventora Backend
 * Handles all API requests with proper error handling and types
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

// Types
export interface GenerateEventRequest {
    prompt: string;
}

export interface GeneratedEventResponse {
    success: boolean;
    data?: {
        title: string;
        description: string;
        categories: string[];
        suggestedLocation: {
            city: string;
            country: string;
            locationType: 'physical' | 'virtual' | 'hybrid';
        };
        suggestedDate?: string;
        estimatedDuration?: number;
        suggestedCapacity?: number;
        keywords: string[];
        aiGeneratedBanner?: {
            imageData: string; // base64 encoded image
            prompt: string;
            source: 'huggingface-sdxl';
        };
        coverImages: Array<{
            id: string;
            url: string;
            thumb: string;
            photographer: string;
            photographerUrl: string;
            alt: string;
            downloadUrl?: string;
        }>;
    };
    error?: string;
}

export interface CreateEventRequest {
    title: string;
    description: string;
    categories: string[];
    coverImage: {
        url: string;
        alt: string;
        photographer?: string;
        photographerUrl?: string;
        downloadUrl?: string;
        source: 'unsplash' | 'upload' | 'huggingface-sdxl';
    };
    locationType: 'physical' | 'virtual' | 'hybrid';
    address?: string;
    city: string;
    country: string;
    coordinates?: { lat: number; lng: number };
    virtualLink?: string;
    startTime: string;
    endTime: string;
    timezone?: string;
    capacity?: number;
    ticketPrice?: number;
}

/**
 * Upload event image
 */
export async function uploadEventImage(file: File): Promise<{ success: boolean; data?: { url: string }; error?: string }> {
    try {
        const token = await getAuthToken();

        if (!token) {
            throw new Error('You must be logged in to upload images');
        }

        const formData = new FormData();
        formData.append('image', file);

        const response = await fetch(`${API_URL}/api/events/upload-image`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
            body: formData,
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to upload image');
        }

        return {
            success: true,
            // Uploaded images are stored in Supabase Storage and returned as absolute URLs
            data: { url: data.data.url.startsWith('http') ? data.data.url : `${API_URL}${data.data.url}` }
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to upload image. Please try again.',
        };
    }
}

// ==========================================
// Get Events with Filters
// ==========================================

export interface GetEventsParams {
    search?: string;
    categories?: string[];
    city?: string;
    country?: string;
    startDate?: string;
    endDate?: string;
    minPrice?: number;
    maxPrice?: number;
    locationType?: 'physical' | 'virtual' | 'hybrid';
    sortBy?: 'date' | 'price' | 'startTime' | 'createdAt' | 'popularity';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
}

export interface EventsResponse {
    events: any[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasMore: boolean;
    };
}

/**
 * Get events with filters and pagination
 */
export async function getEvents(params: GetEventsParams = {}): Promise<{ success: boolean; data?: EventsResponse; error?: string }> {
    try {
        // Build query string
        const queryParams = new URLSearchParams();

        if (params.search) queryParams.append('search', params.search);
        if (params.categories && params.categories.length > 0) {
            queryParams.append('categories', params.categories.join(','));
        }
        if (params.city) queryParams.append('city', params.city);
        if (params.country) queryParams.append('country', params.country);
        if (params.startDate) queryParams.append('startDate', params.startDate);
        if (params.endDate) queryParams.append('endDate', params.endDate);
        if (params.minPrice !== undefined) queryParams.append('minPrice', params.minPrice.toString());
        if (params.maxPrice !== undefined) queryParams.append('maxPrice', params.maxPrice.toString());
        if (params.locationType) queryParams.append('locationType', params.locationType);
        if (params.sortBy) queryParams.append('sortBy', params.sortBy);
        if (params.sortOrder) queryParams.append('sortOrder', params.sortOrder);
        if (params.page) queryParams.append('page', params.page.toString());
        if (params.limit) queryParams.append('limit', params.limit.toString());

        const url = `${API_URL}/api/events${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;

        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch events');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch events',
        };
    }
}

// ==========================================
// User Preferences API
// ==========================================

export interface UserPreferences {
    userId: string;
    interests: string[];
    location?: {
        city: string;
        country: string;
        coordinates?: { lat: number; lng: number };
    };
    notificationSettings?: {
        email: boolean;
        eventReminders: boolean;
        weeklyDigest: boolean;
    };
    privacySettings?: {
        profileVisibility: 'public' | 'private';
        showLocation: boolean;
    };
    createdAt: string;
    updatedAt: string;
}

/**
 * Create or update user preferences
 */
export async function saveUserPreferences(preferences: {
    interests: string[];
    location?: { city: string; country: string; coordinates?: { lat: number; lng: number } };
    notificationSettings?: { email: boolean; eventReminders: boolean; weeklyDigest: boolean };
    privacySettings?: { profileVisibility: 'public' | 'private'; showLocation: boolean };
}): Promise<{ success: boolean; data?: UserPreferences; error?: string }> {
    try {
        const token = await getAuthToken();

        if (!token) {
            throw new Error('You must be logged in');
        }

        const response = await fetch(`${API_URL}/api/user/preferences`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify(preferences),
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to save preferences');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to save preferences',
        };
    }
}

/**
 * Get user preferences
 */
export async function getUserPreferences(): Promise<{ success: boolean; data?: UserPreferences | null; error?: string }> {
    try {
        const token = await getAuthToken();

        if (!token) {
            throw new Error('You must be logged in');
        }

        const response = await fetch(`${API_URL}/api/user/preferences`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch preferences');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch preferences',
        };
    }
}

/**
 * Get auth token from Supabase session
 */
async function getAuthToken(): Promise<string | null> {
    if (typeof window === 'undefined') return null;

    try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token || null;
    } catch (error) {
        console.error('Failed to get auth token:', error);
        return null;
    }
}

/**
 * Generate event from AI prompt
 */
export async function generateEventFromPrompt(prompt: string): Promise<GeneratedEventResponse> {
    try {
        const token = await getAuthToken();
        if (!token) {
            throw new Error('You must be logged in to generate events');
        }

        const response = await fetch(`${API_URL}/api/ai/generate-event`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ prompt }),
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to generate event');
        }

        return data;
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to generate event. Please try again.',
        };
    }
}

/**
 * Create a new event
 */
export async function createEvent(eventData: CreateEventRequest) {
    try {
        const token = await getAuthToken();

        if (!token) {
            throw new Error('You must be logged in to create an event');
        }

        const response = await fetch(`${API_URL}/api/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify(eventData),
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to create event');
        }

        return data;
    } catch (error: any) {
        console.error('API Error:', error);
        throw error;
    }
}

/**
 * Get event by ID
 */
export async function getEventById(id: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        // Token is optional: lets organizers load their own draft events
        const token = await getAuthToken();
        const response = await fetch(`${API_URL}/api/events/${id}`, {
            method: 'GET',
            headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch event');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch event'
        };
    }
}

/**
 * Get events created by the authenticated user
 */
export async function getMyEvents(
    status?: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const params = new URLSearchParams();
        if (status && status !== 'all') {
            params.append('status', status);
        }

        const response = await fetch(
            `${API_URL}/api/events/my-events?${params}`,
            {
                headers: {
                    'Authorization': `Bearer ${token}`,
                },
            }
        );

        const data = await response.json();
        return data;
    } catch (error: any) {
        return {
            success: false,
            error: error.message || 'Failed to fetch your events'
        };
    }
}

/**
 * Update an existing event
 */
export async function updateEvent(
    id: string,
    eventData: Partial<CreateEventRequest>
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const response = await fetch(`${API_URL}/api/events/${id}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify(eventData),
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to update event');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to update event'
        };
    }
}

/**
 * Delete an event
 */
export async function deleteEvent(
    id: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const response = await fetch(`${API_URL}/api/events/${id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to delete event');
        }

        return {
            success: true,
            message: data.message || 'Event deleted successfully'
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to delete event'
        };
    }
}

/**
 * Register for an event (RSVP)
 */
export async function registerForEvent(
    eventId: string
): Promise<{ success: boolean; data?: any; message?: string; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const response = await fetch(`${API_URL}/api/events/${eventId}/register`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to register for event');
        }

        return {
            success: true,
            data: data.data,
            message: data.message
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to register for event'
        };
    }
}

/**
 * Cancel event registration
 */
export async function cancelRegistration(
    eventId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const response = await fetch(`${API_URL}/api/events/${eventId}/register`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to cancel registration');
        }

        return {
            success: true,
            message: data.message
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to cancel registration'
        };
    }
}

/**
 * Get event attendees (organizer only)
 */
export async function getEventAttendees(
    eventId: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const response = await fetch(`${API_URL}/api/events/${eventId}/attendees`, {
            headers: {
                'Authorization': `Bearer ${token}`,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch attendees');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch attendees'
        };
    }
}

/**
 * Get user's registered events
 */
export async function getMyRegistrations(): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required'
            };
        }

        const response = await fetch(`${API_URL}/api/events/my-registrations`, {
            headers: {
                'Authorization': `Bearer ${token}`,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch registrations');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch registrations'
        };
    }
}

/**
 * Get registration status for an event
 */
export async function getRegistrationStatus(
    eventId: string
): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
        const token = await getAuthToken();

        const response = await fetch(`${API_URL}/api/events/${eventId}/registration-status`, {
            headers: token ? {
                'Authorization': `Bearer ${token}`,
            } : {},
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch registration status');
        }

        return {
            success: true,
            data: data.data
        };
    } catch (error: any) {
        console.error('API Error:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch registration status'
        };
    }
}

// ==========================================
// Tickets & check-in
// ==========================================

export interface TicketInfo {
    ticketNumber: string;
    status: 'ACTIVE' | 'USED' | 'CANCELLED' | 'EXPIRED';
    checkedInAt: string | null;
    /** PNG data URL; null once the ticket has been used */
    qrImage: string | null;
}

export type CheckInResult =
    | 'checked_in'
    | 'already_checked_in'
    | 'cancelled'
    | 'wrong_event'
    | 'not_found'
    | 'invalid_code'
    | 'error';

export interface CheckInResponse {
    success: boolean;
    result: CheckInResult;
    error?: string;
    attendee?: { name: string; email: string; ticketNumber: string; checkedInAt?: string | null };
}

export interface CheckInSummary {
    event: { id: string; title: string; startTime: string; endTime: string };
    registered: number;
    checkedIn: number;
    recent: { attendeeName: string; ticketNumber: string; checkedInAt: string }[];
}

/** Check in a ticket by its scanned QR text or ticket number (organizer only). */
export async function checkInTicket(eventId: string, code: string): Promise<CheckInResponse> {
    try {
        const token = await getAuthToken();
        if (!token) return { success: false, result: 'error', error: 'Your session expired. Sign in again.' };

        const response = await fetch(`${API_URL}/api/events/${eventId}/check-in`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ code }),
        });
        const data = await response.json();
        return { success: response.ok, result: data.result ?? (response.ok ? 'checked_in' : 'error'), error: data.error, attendee: data.attendee };
    } catch {
        return { success: false, result: 'error', error: 'Couldn’t reach the server. Check the connection.' };
    }
}

/** Counts and latest check-ins for an event (organizer only). */
export async function getCheckInSummary(eventId: string): Promise<{ success: boolean; data?: CheckInSummary; error?: string }> {
    try {
        const token = await getAuthToken();
        if (!token) return { success: false, error: 'Authentication required' };

        const response = await fetch(`${API_URL}/api/events/${eventId}/check-in`, {
            headers: { 'Authorization': `Bearer ${token}` },
            cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Couldn’t load check-in details');
        return { success: true, data: data.data };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

// ─── Analytics ───────────────────────────────────────────────────────────────

/** The viewer's IANA time zone, so "per day" means their calendar days. */
function browserTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

export interface DailyActivity {
    date: string; // YYYY-MM-DD in the viewer's time zone
    registrations: number;
    cancellations: number;
    views: number;
}

export interface PeriodCounts {
    registrations: number;
    cancellations: number;
    views: number;
}

export interface OrganizerAnalytics {
    timeZone: string;
    period: { days: number; from: string; to: string };
    totals: {
        events: number;
        upcoming: number;
        registered: number;
        views: number;
        checkedIn: number;
        pastRegistered: number;
        ticketValue: number;
    };
    current: PeriodCounts;
    previous: PeriodCounts;
    daily: DailyActivity[];
    categories: { category: string; registrations: number }[];
    upcoming: { id: string; title: string; startTime: string; capacity: number | null; registered: number }[];
    past: { id: string; title: string; startTime: string; registered: number; checkedIn: number }[];
}

export interface EventAnalytics {
    timeZone: string;
    event: {
        id: string;
        title: string;
        status: string;
        capacity: number | null;
        ticketPrice: number;
        startTime: string;
        endTime: string;
        city: string;
        country: string;
        hasStarted: boolean;
        hasEnded: boolean;
    };
    totals: { views: number; registered: number; cancelled: number; checkedIn: number; ticketValue: number };
    daily: (DailyActivity & { total: number })[];
    arrivals: { at: string; count: number }[];
    bucketMinutes: number;
}

async function getWithAuth<T>(path: string, fallbackError: string): Promise<{ success: boolean; data?: T; error?: string; status?: number }> {
    try {
        const token = await getAuthToken();
        if (!token) return { success: false, error: 'Your session expired. Sign in again.', status: 401 };
        const response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return { success: false, error: data.error || fallbackError, status: response.status };
        return { success: true, data: data.data };
    } catch {
        return { success: false, error: 'Couldn’t reach the server. Check the connection.' };
    }
}

/** Analytics across all of the signed-in organizer's events. */
export function getOrganizerAnalytics(days: 7 | 30 | 90) {
    const tz = encodeURIComponent(browserTimeZone());
    return getWithAuth<OrganizerAnalytics>(`/api/events/analytics?days=${days}&tz=${tz}`, 'Couldn’t load analytics');
}

/** Analytics for one event (organizer only). */
export function getEventAnalytics(eventId: string) {
    const tz = encodeURIComponent(browserTimeZone());
    return getWithAuth<EventAnalytics>(`/api/events/${eventId}/analytics?tz=${tz}`, 'Couldn’t load analytics for this event');
}

/** Count one page view per browser session (fire-and-forget; never throws). */
export function recordEventView(eventId: string): void {
    try {
        const key = `eventora:viewed:${eventId}`;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
        getAuthToken()
            .then((token) =>
                fetch(`${API_URL}/api/events/${eventId}/view`, {
                    method: 'POST',
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                    keepalive: true,
                })
            )
            .catch(() => {});
    } catch {
        // sessionStorage unavailable (private mode etc.): skip counting
    }
}

// ─── Discovery ───────────────────────────────────────────────────────────────

export interface DiscoveryEvent {
    id: string;
    title: string;
    categories: string[];
    city: string;
    country: string;
    startTime: string;
    endTime: string;
    ticketPrice: number;
    capacity: number | null;
    locationType: string;
    registeredCount: number;
    recentRegistrations: number;
    recentViews: number;
    /** Why it was recommended, e.g. "Matches your interest in Music" */
    reasons?: string[];
}

export interface TrendingResponse {
    /** 'activity': ranked by this week's registrations and views. 'upcoming': nothing active yet, soonest first. */
    basis: 'activity' | 'upcoming';
    windowDays: number;
    events: DiscoveryEvent[];
}

export interface RecommendedResponse {
    /** 'personal': based on interests, city and past registrations. 'popular': not enough to go on. */
    basis: 'personal' | 'popular';
    events: DiscoveryEvent[];
}

/** Most active upcoming events this week (optionally in one city, plus online events). */
export async function getTrendingEvents(city?: string): Promise<{ success: boolean; data?: TrendingResponse; error?: string }> {
    try {
        const query = new URLSearchParams({ limit: '10' });
        if (city) query.set('city', city);
        const response = await fetch(`${API_URL}/api/events/trending?${query}`, { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return { success: false, error: data.error || 'Couldn’t load trending events' };
        return { success: true, data: data.data };
    } catch {
        return { success: false, error: 'Couldn’t reach the server.' };
    }
}

/** Personal picks when signed in (popular events otherwise). */
export async function getRecommendedEvents(): Promise<{ success: boolean; data?: RecommendedResponse; error?: string }> {
    try {
        const token = await getAuthToken();
        const response = await fetch(`${API_URL}/api/events/recommended?limit=4`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return { success: false, error: data.error || 'Couldn’t load recommendations' };
        return { success: true, data: data.data };
    } catch {
        return { success: false, error: 'Couldn’t reach the server.' };
    }
}
