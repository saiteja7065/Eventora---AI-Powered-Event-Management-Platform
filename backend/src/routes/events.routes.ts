import { Router } from 'express';
import {
    uploadEventImage,
    createEvent,
    getEvents,
    getEventById,
    updateEvent,
    deleteEvent,
    getMyEvents
} from '../controllers/events.controller.js';
import { authenticateUser, optionalAuth } from '../middleware/auth.middleware.js';
import { rateLimit } from '../middleware/rateLimit.middleware.js';
import { checkInTicket, getCheckInSummary } from '../controllers/checkin.controller.js';
import { getEventAnalytics, getOrganizerAnalytics, recordEventView } from '../controllers/analytics.controller.js';
import { getRecommendedEvents, getTrendingEvents } from '../controllers/discovery.controller.js';
import { uploadEventImage as uploadMiddleware } from '../middleware/upload.middleware.js';
import {
    registerForEvent,
    cancelRegistration,
    getEventAttendees,
    getMyRegistrations,
    getRegistrationStatus
} from '../controllers/registrations.controller.js';

const router = Router();

/**
 * Events Routes
 * /api/events/*
 */

// GET /api/events - Get all events (public, with optional auth for personalization)
router.get('/', optionalAuth, getEvents);

// GET /api/events/my-events - Get user's created events (requires auth)
router.get('/my-events', authenticateUser, getMyEvents);

// GET /api/events/my-registrations - Get user's registered events (requires auth)
// IMPORTANT: Must be before /:id route to prevent route matching conflict
router.get('/my-registrations', authenticateUser, getMyRegistrations);

// GET /api/events/trending - Most active upcoming events this week (public)
router.get('/trending', getTrendingEvents);

// GET /api/events/recommended - Personal picks when signed in, popular events otherwise
router.get('/recommended', optionalAuth, getRecommendedEvents);

// GET /api/events/analytics - Analytics across the user's events (requires auth)
router.get('/analytics', authenticateUser, getOrganizerAnalytics);

// GET /api/events/:id - Get event by ID (public if published; drafts visible to their creator)
router.get('/:id', optionalAuth, getEventById);

// POST /api/events/upload-image - Upload event image (requires auth)
router.post('/upload-image', authenticateUser, uploadMiddleware.single('image'), uploadEventImage);

// POST /api/events - Create event (requires auth)
router.post('/', authenticateUser, createEvent);

// PATCH /api/events/:id - Update event (requires auth)
router.patch('/:id', authenticateUser, updateEvent);

// DELETE /api/events/:id - Delete event (requires auth)
router.delete('/:id', authenticateUser, deleteEvent);

// Registration routes

// GET /api/events/:id/registration-status - Get registration status for event
router.get('/:id/registration-status', optionalAuth, getRegistrationStatus);

// GET /api/events/:id/attendees - Get event attendees (organizer only, requires auth)
router.get('/:id/attendees', authenticateUser, getEventAttendees);

// POST /api/events/:id/register - Register for event (requires auth)
router.post('/:id/register', authenticateUser, registerForEvent);

// DELETE /api/events/:id/register - Cancel registration (requires auth)
router.delete('/:id/register', authenticateUser, cancelRegistration);

// Venue check-in (organizer only)
// GET  /api/events/:id/check-in - Counts and latest check-ins
router.get('/:id/check-in', authenticateUser, getCheckInSummary);
// POST /api/events/:id/check-in - Check in a ticket by QR code or ticket number
// (rate limited to slow down guessing ticket numbers)
router.post('/:id/check-in', authenticateUser, rateLimit({ windowMs: 60 * 1000, max: 120 }), checkInTicket);

// Analytics
// GET  /api/events/:id/analytics - One event's analytics (organizer only)
router.get('/:id/analytics', authenticateUser, getEventAnalytics);
// POST /api/events/:id/view - Count a page view (public; the page sends it once per visit)
router.post('/:id/view', optionalAuth, rateLimit({ windowMs: 60 * 1000, max: 60 }), recordEventView);

export default router;
