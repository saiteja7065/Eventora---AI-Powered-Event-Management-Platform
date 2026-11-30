/**
 * End-to-end API smoke test against a running backend.
 *
 * Needs:  backend running (npm run dev), and test accounts in eventora/.env.test.local:
 *   TEST_ORGANIZER_EMAIL / TEST_ORGANIZER_PASSWORD / TEST_ATTENDEE_EMAIL / TEST_ATTENDEE_PASSWORD
 * Run:    npm run test:e2e --workspace=backend
 *
 * Creates events/registrations as the test users and deletes the events it created at the end.
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env.test.local') });

const API = process.env.E2E_API_URL || `http://localhost:${process.env.PORT || 5000}`;
const anonKey = process.env.SUPABASE_ANON_KEY!;
const supabase = createClient(process.env.SUPABASE_URL!, anonKey, { auth: { persistSession: false } });

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: unknown, detail?: unknown) {
    if (condition) {
        passed++;
        console.log(`  ✅ ${name}`);
    } else {
        failures.push(name);
        console.log(`  ❌ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`);
    }
}

/** Decode a QR PNG data URL the same way the venue scanner does (jsQR). */
function decodeQr(dataUrl?: string | null): string | null {
    if (!dataUrl?.startsWith('data:image/png;base64,')) return null;
    const png = PNG.sync.read(Buffer.from(dataUrl.split(',')[1], 'base64'));
    return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null;
}

async function login(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) throw new Error(`Login failed for ${email}: ${error?.message}`);
    return data.session.access_token;
}

async function call(method: string, url: string, token?: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload: FormData | string | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
    }
    const res = await fetch(`${API}${url}`, { method, headers, body: payload });
    const json: any = await res.json().catch(() => null);
    return { status: res.status, body: json };
}

const inDays = (days: number, hour = 10) => {
    const d = new Date(Date.now() + days * 86400000);
    d.setUTCHours(hour, 0, 0, 0);
    return d.toISOString();
};

async function main() {
    const createdEventIds: string[] = [];
    let uploadedUrl: string | null = null;

    console.log(`\nEventora E2E smoke test → ${API}\n`);
    const organizer = await login(process.env.TEST_ORGANIZER_EMAIL!, process.env.TEST_ORGANIZER_PASSWORD!);
    const attendee = await login(process.env.TEST_ATTENDEE_EMAIL!, process.env.TEST_ATTENDEE_PASSWORD!);
    console.log('Logged in as organizer and attendee\n');

    try {
        console.log('Auth & health');
        check('GET /health', (await call('GET', '/health')).status === 200);
        check('AI generation requires login (401)', (await call('POST', '/api/ai/generate-event', undefined, { prompt: 'A long enough prompt' })).status === 401);
        check('Invalid token rejected (401)', (await call('GET', '/api/events/my-events', 'not-a-token')).status === 401);

        console.log('\nOnboarding preferences (attendee)');
        const badPrefs = await call('POST', '/api/user/preferences', attendee, { interests: [] });
        check('Empty interests rejected (400)', badPrefs.status === 400, badPrefs.body);
        const prefs = await call('POST', '/api/user/preferences', attendee, {
            interests: ['technology', 'music'],
            location: { city: 'Hyderabad', country: 'India' },
            notificationSettings: { email: true, eventReminders: true, weeklyDigest: false },
        });
        check('Save preferences', prefs.status === 200 && prefs.body?.data?.interests?.length === 2, prefs.body);
        const getPrefs = await call('GET', '/api/user/preferences', attendee);
        check('Read preferences back', getPrefs.body?.data?.location?.city === 'Hyderabad', getPrefs.body);

        console.log('\nAI generation (organizer)');
        const shortPrompt = await call('POST', '/api/ai/generate-event', organizer, { prompt: 'short' });
        check('Too-short prompt rejected (400)', shortPrompt.status === 400, shortPrompt.body);
        const started = Date.now();
        const ai = await call('POST', '/api/ai/generate-event', organizer, { prompt: 'Weekend tech meetup in Hyderabad about building AI agents' });
        const aiMs = Date.now() - started;
        const gen = ai.body?.data;
        check(`Generate event (${aiMs} ms)`, ai.status === 200 && gen?.title && gen?.description, ai.body);
        check('AI categories use canonical ids', Array.isArray(gen?.categories) && gen.categories.length > 0 && gen.categories.every((c: string) => /^[a-z-]+$/.test(c)), gen?.categories);
        check('AI suggested date is in the future', gen && new Date(gen.suggestedDate) > new Date(), gen?.suggestedDate);
        check('coverImages is a list', Array.isArray(gen?.coverImages), gen?.coverImages);
        if (!gen?.coverImages?.length && !gen?.aiGeneratedBanner) {
            // Optional integrations: the UI falls back to manual upload, so this is a config warning, not a failure
            console.log('  ⚠️  No cover images (check UNSPLASH_ACCESS_KEY / HuggingFace credits) — UI will offer upload');
        } else {
            console.log(`  ℹ️  ${gen.coverImages.length} Unsplash image(s)${gen.aiGeneratedBanner ? ' + AI banner' : ''}`);
        }

        console.log('\nCreate events (organizer)');
        const cover = gen?.coverImages?.[0]
            ? { url: gen.coverImages[0].url, alt: gen.coverImages[0].alt, photographer: gen.coverImages[0].photographer, photographerUrl: gen.coverImages[0].photographerUrl, downloadUrl: gen.coverImages[0].downloadUrl, source: 'unsplash' }
            : { url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87', alt: 'Event', source: 'unsplash' };
        const aiEvent = await call('POST', '/api/events', organizer, {
            title: gen?.title ?? 'AI Meetup',
            description: gen?.description ?? 'A meetup generated for the end-to-end test.',
            categories: ['Technology', 'networking'], // label + id: both must normalize
            coverImage: cover,
            locationType: 'physical',
            city: 'Hyderabad',
            country: 'India',
            startTime: inDays(10),
            endTime: inDays(10, 14),
            capacity: 50,
            ticketPrice: 0,
        });
        check('Create AI-assisted event (201)', aiEvent.status === 201, aiEvent.body);
        check('Categories normalized to ids', JSON.stringify(aiEvent.body?.data?.categories) === '["technology","networking"]', aiEvent.body?.data?.categories);
        const freeEventId = aiEvent.body?.data?.id;
        if (freeEventId) createdEventIds.push(freeEventId);

        // 1x1 PNG upload for the manual event
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
        const form = new FormData();
        form.append('image', new Blob([png], { type: 'image/png' }), 'cover.png');
        const upload = await call('POST', '/api/events/upload-image', organizer, form);
        check('Upload cover image to Supabase Storage', upload.status === 200 && /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//.test(upload.body?.data?.url ?? ''), upload.body);
        uploadedUrl = upload.body?.data?.url ?? null;
        const fetched = upload.body?.data?.url ? await fetch(upload.body.data.url) : null;
        check('Uploaded image is publicly reachable', fetched?.status === 200 && fetched.headers.get('content-type') === 'image/png', fetched?.status);
        const fakeForm = new FormData();
        fakeForm.append('image', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'fake.png');
        const fake = await call('POST', '/api/events/upload-image', organizer, fakeForm);
        check('File pretending to be a PNG rejected (400)', fake.status === 400, fake.body);
        const badForm = new FormData();
        badForm.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'x.txt');
        const badUpload = await call('POST', '/api/events/upload-image', organizer, badForm);
        check('Non-image upload rejected (400)', badUpload.status === 400, badUpload.body);

        const manual = await call('POST', '/api/events', organizer, {
            title: 'Indie Music Night',
            description: 'An evening of live indie bands and good vibes.',
            categories: ['music'],
            coverImage: { url: upload.body?.data?.url, alt: 'Indie Music Night', source: 'upload' },
            locationType: 'physical',
            city: 'Bangalore',
            country: 'India',
            startTime: inDays(20, 13),
            endTime: inDays(20, 17),
            capacity: 1,
            ticketPrice: 499,
        });
        check('Create manual paid event with capacity 1 (201)', manual.status === 201, manual.body);
        const paidEventId = manual.body?.data?.id;
        if (paidEventId) createdEventIds.push(paidEventId);

        const ssrf = await call('POST', '/api/events', organizer, {
            ...manual.body?.data, id: undefined, creatorId: undefined, status: undefined, createdAt: undefined, updatedAt: undefined, timezone: undefined,
            coverImage: { url: 'https://images.unsplash.com/x', source: 'unsplash', downloadUrl: 'http://169.254.169.254/latest/meta-data' },
        });
        check('Non-Unsplash download URL rejected (400)', ssrf.status === 400, ssrf.body);
        const invalid = await call('POST', '/api/events', organizer, { title: 'x' });
        check('Invalid event rejected (400)', invalid.status === 400, invalid.body);
        const backwards = await call('POST', '/api/events', organizer, { ...manual.body?.data, id: undefined, creatorId: undefined, status: undefined, createdAt: undefined, updatedAt: undefined, timezone: undefined, endTime: inDays(19) });
        check('End before start rejected (400)', backwards.status === 400, backwards.body);

        console.log('\nDiscovery (public)');
        const list = await call('GET', '/api/events?limit=50');
        const listed = list.body?.data?.events ?? [];
        check('Public list includes both events', [freeEventId, paidEventId].every((id) => listed.some((e: any) => e.id === id)), listed.map((e: any) => e.id));
        check('No organizer emails in public list', !JSON.stringify(list.body).includes('@eventora.test'));
        const tech = await call('GET', '/api/events?categories=technology');
        check('Category filter: technology', tech.body?.data?.events?.some((e: any) => e.id === freeEventId) && !tech.body?.data?.events?.some((e: any) => e.id === paidEventId));
        const city = await call('GET', '/api/events?city=bangalore');
        check('City filter (case-insensitive)', city.body?.data?.events?.some((e: any) => e.id === paidEventId) && city.body.data.events.every((e: any) => /bangalore/i.test(e.city)), city.body?.data?.events?.map((e: any) => e.city));
        const free = await call('GET', '/api/events?maxPrice=0');
        check('Free filter', free.body?.data?.events?.every((e: any) => e.ticketPrice === 0));
        const priceDesc = await call('GET', '/api/events?sortBy=price&sortOrder=desc');
        const priceOrder = (priceDesc.body?.data?.events ?? []).map((e: any) => e.id);
        check('Sort by price desc', priceOrder.indexOf(paidEventId) !== -1 && priceOrder.indexOf(paidEventId) < priceOrder.indexOf(freeEventId), priceOrder);
        const dateRange = await call('GET', `/api/events?startDate=${inDays(15, 0)}&endDate=${inDays(25, 0)}`);
        const inRange = (dateRange.body?.data?.events ?? []).map((e: any) => e.id);
        check('Date range filter', inRange.includes(paidEventId) && !inRange.includes(freeEventId), inRange);
        const search = await call('GET', '/api/events?search=indie');
        check('Text search', search.body?.data?.events?.some((e: any) => e.id === paidEventId));
        const detail = await call('GET', `/api/events/${paidEventId}`);
        check('Event detail is public', detail.status === 200 && detail.body?.data?.title === 'Indie Music Night');
        check('Event detail hides organizer email', detail.body?.data?.creator && !('email' in detail.body.data.creator));

        console.log('\nEditing & permissions');
        check('Attendee cannot edit (403)', (await call('PATCH', `/api/events/${paidEventId}`, attendee, { title: 'Hacked title' })).status === 403);
        const hijack = await call('PATCH', `/api/events/${paidEventId}`, organizer, { creatorId: 'someone-else' });
        check('creatorId cannot be changed (400)', hijack.status === 400, hijack.body);
        const rename = await call('PATCH', `/api/events/${paidEventId}`, organizer, { title: 'Indie Music Night 2026' });
        check('Organizer can edit', rename.status === 200 && rename.body?.data?.title === 'Indie Music Night 2026', rename.body);
        await call('PATCH', `/api/events/${paidEventId}`, organizer, { status: 'DRAFT' });
        check('Draft hidden from public (404)', (await call('GET', `/api/events/${paidEventId}`)).status === 404);
        check('Draft visible to its organizer', (await call('GET', `/api/events/${paidEventId}`, organizer)).status === 200);
        check('Draft not in public list', !(await call('GET', '/api/events?limit=50')).body?.data?.events?.some((e: any) => e.id === paidEventId));
        await call('PATCH', `/api/events/${paidEventId}`, organizer, { status: 'PUBLISHED' });

        console.log('\nRegistrations');
        const ownReg = await call('POST', `/api/events/${freeEventId}/register`, organizer);
        check('Organizer cannot register for own event (400)', ownReg.status === 400, ownReg.body);
        const reg = await call('POST', `/api/events/${freeEventId}/register`, attendee);
        check('Attendee registers (201)', reg.status === 201, reg.body);
        check('Duplicate registration rejected (400)', (await call('POST', `/api/events/${freeEventId}/register`, attendee)).status === 400);
        const status1 = await call('GET', `/api/events/${freeEventId}/registration-status`, attendee);
        check('Registration status: registered, 1/50', status1.body?.data?.isRegistered === true && status1.body?.data?.confirmedCount === 1, status1.body);
        const regPaid = await call('POST', `/api/events/${paidEventId}/register`, attendee);
        check('Register for capacity-1 event', regPaid.status === 201, regPaid.body);
        const status2 = await call('GET', `/api/events/${paidEventId}/registration-status`);
        check('Capacity-1 event now full', status2.body?.data?.isFull === true, status2.body);

        const myRegs = await call('GET', '/api/events/my-registrations', attendee);
        const myRegIds = (myRegs.body?.data ?? []).map((r: any) => r.event?.id);
        check('My registrations lists both events', myRegIds.includes(freeEventId) && myRegIds.includes(paidEventId), myRegs.body?.data?.map((r: any) => r.event?.title));
        const attendees = await call('GET', `/api/events/${freeEventId}/attendees`, organizer);
        check('Organizer sees attendee list', attendees.body?.data?.length === 1 && attendees.body.data[0].user.email === process.env.TEST_ATTENDEE_EMAIL, attendees.body);
        check('Attendee cannot view attendee list (403)', (await call('GET', `/api/events/${freeEventId}/attendees`, attendee)).status === 403);
        const myEvents = await call('GET', '/api/events/my-events', organizer);
        const statsFree = myEvents.body?.data?.find((e: any) => e.id === freeEventId)?.stats;
        check('Dashboard RSVP count is real (1)', statsFree?.rsvps === 1, statsFree);

        console.log('\nTickets & check-in');
        const ticketNumberRe = /^EVT-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
        const regTicket = reg.body?.data?.ticket;
        check('Registering issues a ticket', ticketNumberRe.test(regTicket?.ticketNumber ?? '') && regTicket?.status === 'ACTIVE', regTicket && { ...regTicket, qrImage: regTicket.qrImage?.slice(0, 30) });
        check('Ticket includes a QR image', typeof regTicket?.qrImage === 'string' && regTicket.qrImage.startsWith('data:image/png;base64,'));
        const myTickets = await call('GET', '/api/events/my-registrations', attendee);
        const listedTicket = myTickets.body?.data?.find((r: any) => r.event?.id === freeEventId)?.ticket;
        check('My tickets returns the same ticket', listedTicket?.ticketNumber === regTicket?.ticketNumber);
        const statusWithTicket = await call('GET', `/api/events/${freeEventId}/registration-status`, attendee);
        check('Registration status includes the ticket', statusWithTicket.body?.data?.ticket?.ticketNumber === regTicket?.ticketNumber);

        const ticketNo = regTicket?.ticketNumber as string;
        check('Attendee cannot check people in (403)', (await call('POST', `/api/events/${freeEventId}/check-in`, attendee, { code: ticketNo })).status === 403);
        check('Garbage code rejected (400)', (await call('POST', `/api/events/${freeEventId}/check-in`, organizer, { code: 'hello' })).body?.result === 'invalid_code');
        check('Unknown ticket number (404)', (await call('POST', `/api/events/${freeEventId}/check-in`, organizer, { code: 'EVT-2222-2222' })).body?.result === 'not_found');
        check('Ticket for another event is refused', (await call('POST', `/api/events/${paidEventId}/check-in`, organizer, { code: ticketNo })).body?.result === 'wrong_event');
        const checkin = await call('POST', `/api/events/${freeEventId}/check-in`, organizer, { code: ticketNo.toLowerCase().replace(/-/g, '') });
        check('Check in by ticket number (any case, no dashes)', checkin.body?.result === 'checked_in' && checkin.body?.attendee?.email === process.env.TEST_ATTENDEE_EMAIL, checkin.body);
        const again = await call('POST', `/api/events/${freeEventId}/check-in`, organizer, { code: ticketNo.slice(4) });
        check('Second scan (number typed without EVT-) says already checked in', again.status === 409 && again.body?.result === 'already_checked_in' && again.body?.attendee?.checkedInAt, again.body);
        const summary = await call('GET', `/api/events/${freeEventId}/check-in`, organizer);
        check('Check-in summary: 1 of 1', summary.body?.data?.checkedIn === 1 && summary.body?.data?.registered === 1 && summary.body?.data?.recent?.[0]?.ticketNumber === ticketNo, summary.body?.data);
        const afterCheckIn = await call('GET', `/api/events/${freeEventId}/registration-status`, attendee);
        check('Used ticket shows as checked in, without QR', afterCheckIn.body?.data?.ticket?.status === 'USED' && afterCheckIn.body?.data?.ticket?.qrImage === null);
        const attendeeList = await call('GET', `/api/events/${freeEventId}/attendees`, organizer);
        check('Attendee list shows check-in', attendeeList.body?.data?.[0]?.ticket?.status === 'USED');

        // Cancel before the event, then come back: the old code dies, a new one works
        const paidBefore = (await call('GET', `/api/events/${paidEventId}/registration-status`, attendee)).body?.data?.ticket;
        const oldCode = decodeQr(paidBefore?.qrImage);
        await call('DELETE', `/api/events/${paidEventId}/register`, attendee);
        const cancelledCode = await call('POST', `/api/events/${paidEventId}/check-in`, organizer, { code: oldCode ?? '' });
        check('Cancelled ticket is refused at the door', cancelledCode.body?.result === 'cancelled', cancelledCode.body);
        const backAgain = await call('POST', `/api/events/${paidEventId}/register`, attendee);
        const freshTicket = backAgain.body?.data?.ticket;
        check('Re-registering gives a fresh, usable ticket', backAgain.status === 200 && freshTicket?.status === 'ACTIVE' && freshTicket?.ticketNumber === paidBefore?.ticketNumber && decodeQr(freshTicket?.qrImage) !== oldCode, freshTicket?.status);
        const oldCodeAgain = await call('POST', `/api/events/${paidEventId}/check-in`, organizer, { code: oldCode ?? '' });
        check('The old QR code no longer works', oldCodeAgain.body?.result === 'not_found', oldCodeAgain.body);

        // Decode the paid event's real QR image (as the camera scanner would) and check in with it
        const paidStatus = await call('GET', `/api/events/${paidEventId}/registration-status`, attendee);
        const scanned = decodeQr(paidStatus.body?.data?.ticket?.qrImage);
        check('Ticket QR image decodes to an Eventora ticket', scanned?.startsWith('eventora:ticket:'), scanned?.slice(0, 20));
        const qrScan = await call('POST', `/api/events/${paidEventId}/check-in`, organizer, { code: scanned ?? '' });
        check('Check in by scanning the QR code', qrScan.body?.result === 'checked_in', qrScan.body);

        const cancel = await call('DELETE', `/api/events/${freeEventId}/register`, attendee);
        check('Cancel registration', cancel.status === 200, cancel.body);
        check('Cancelling twice → 404', (await call('DELETE', `/api/events/${freeEventId}/register`, attendee)).status === 404);
        const usedScan = await call('POST', `/api/events/${freeEventId}/check-in`, organizer, { code: ticketNo });
        check('A used ticket keeps its attendance record after cancelling', usedScan.body?.result === 'already_checked_in', usedScan.body);
        const status3 = await call('GET', `/api/events/${freeEventId}/registration-status`, attendee);
        check('Count back to 0 after cancel', status3.body?.data?.confirmedCount === 0 && status3.body?.data?.isRegistered === false, status3.body);
        const rereg = await call('POST', `/api/events/${freeEventId}/register`, attendee);
        check('Re-register after cancel', rereg.status === 200 || rereg.status === 201, rereg.body);
        check('Re-registering after attending keeps the check-in (no second entry)', rereg.body?.data?.ticket?.status === 'USED' && rereg.body?.data?.ticket?.qrImage === null, rereg.body?.data?.ticket?.status);

        await call('DELETE', `/api/events/${freeEventId}/register`, attendee);
        const cancelledScan = await call('POST', `/api/events/${freeEventId}/check-in`, organizer, { code: ticketNo });
        check('Attendance survives cancelling again', cancelledScan.body?.result === 'already_checked_in', cancelledScan.body);
        const myAfterCancel = await call('GET', '/api/events/my-registrations', attendee);
        check('Cancelled ticket leaves My tickets', !myAfterCancel.body?.data?.some((r: any) => r.event?.id === freeEventId));

        console.log('\nAnalytics');
        // Page views: anonymous and attendee visits count; the organizer's own visits don't
        check('Anonymous view recorded (204)', (await call('POST', `/api/events/${paidEventId}/view`)).status === 204);
        await call('POST', `/api/events/${paidEventId}/view`, attendee);
        await call('POST', `/api/events/${paidEventId}/view`, organizer);
        const paidStats = await call('GET', `/api/events/${paidEventId}/analytics?tz=Asia/Kolkata`, organizer);
        const pa = paidStats.body?.data;
        check('Attendee cannot see event analytics (403)', (await call('GET', `/api/events/${paidEventId}/analytics`, attendee)).status === 403);
        check('Views counted, organizer’s own visit excluded', pa?.totals?.views === 2, pa?.totals);
        check('Event totals: 1 registered, 1 checked in', pa?.totals?.registered === 1 && pa?.totals?.checkedIn === 1 && pa?.totals?.cancelled === 0, pa?.totals);
        check('Ticket value = paid ticket price', pa?.totals?.ticketValue === 499, pa?.totals?.ticketValue);
        check('Running total ends at today’s count', pa?.daily?.at(-1)?.total === 1 && pa?.daily?.reduce((s: number, d: any) => s + d.views, 0) === 2, pa?.daily?.at(-1));
        check('Arrivals add up to check-ins', pa?.arrivals?.reduce((s: number, a: any) => s + a.count, 0) === 1 && pa?.bucketMinutes === 15, pa?.arrivals);
        check('Uses the requested time zone', pa?.timeZone === 'Asia/Kolkata');

        const freeStats = (await call('GET', `/api/events/${freeEventId}/analytics`, organizer)).body?.data;
        check('Cancellations counted, attendance kept', freeStats?.totals?.registered === 0 && freeStats?.totals?.cancelled === 1 && freeStats?.totals?.checkedIn === 1, freeStats?.totals);
        check('Running total drops after cancelling', freeStats?.daily?.at(-1)?.total === 0 && freeStats?.daily?.some((d: any) => d.cancellations > 0), freeStats?.daily?.at(-1));
        check('Unknown time zone falls back to UTC', freeStats?.timeZone === 'UTC');

        // Drafts don't collect views
        await call('PATCH', `/api/events/${freeEventId}`, organizer, { status: 'DRAFT' });
        await call('POST', `/api/events/${freeEventId}/view`);
        check('Draft views not counted', (await call('GET', `/api/events/${freeEventId}/analytics`, organizer)).body?.data?.totals?.views === 0);
        await call('PATCH', `/api/events/${freeEventId}`, organizer, { status: 'PUBLISHED' });

        const overview = await call('GET', '/api/events/analytics?days=7&tz=Asia/Kolkata', organizer);
        const ov = overview.body?.data;
        check('Overview: 7 daily points ending today', overview.status === 200 && ov?.daily?.length === 7 && ov?.period?.to === ov?.daily?.at(-1)?.date, ov?.period);
        check('Overview counts this run’s activity', ov?.current?.views >= 2 && ov?.current?.registrations >= 2 && ov?.current?.cancellations >= 1, ov?.current);
        check('Overview lists categories', ov?.categories?.some((c: any) => c.category === 'music'), ov?.categories);
        check('Overview: only 7, 30 or 90 days (400)', (await call('GET', '/api/events/analytics?days=5', organizer)).status === 400);
        check('Overview requires login (401)', (await call('GET', '/api/events/analytics')).status === 401);
        const myEventsViews = await call('GET', '/api/events/my-events', organizer);
        check('My events shows real view counts', myEventsViews.body?.data?.find((e: any) => e.id === paidEventId)?.stats?.views === 2);

        console.log('\nTrending & recommendations');
        // A fictional city keeps real events in the shared database out of these checks
        const jazz = await call('POST', '/api/events', organizer, {
            title: 'Jazz in the Park',
            description: 'Live jazz trios on the lawn. Bring a blanket.',
            categories: ['music'],
            coverImage: { url: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629', alt: 'Jazz in the Park', source: 'unsplash' },
            locationType: 'physical',
            city: 'Testville',
            country: 'India',
            startTime: inDays(10, 12),
            endTime: inDays(10, 15),
            capacity: 20,
            ticketPrice: 0,
        });
        const jazzId = jazz.body?.data?.id;
        if (jazzId) createdEventIds.push(jazzId);
        await call('PATCH', `/api/events/${jazzId}`, organizer, { status: 'PUBLISHED' });

        const trending = (await call('GET', '/api/events/trending?limit=20')).body?.data;
        const trendingIds = (trending?.events ?? []).map((e: any) => e.id);
        check('Trending ranks events with activity this week', trending?.basis === 'activity' && trendingIds.includes(paidEventId) && !trendingIds.includes(jazzId), { basis: trending?.basis, n: trendingIds.length });
        const quietCity = (await call('GET', '/api/events/trending?city=Testville')).body?.data;
        check('No activity in a city → soonest events, labelled as such', quietCity?.basis === 'upcoming' && quietCity?.events?.[0]?.id === jazzId, quietCity);
        check('Trending limit is validated (400)', (await call('GET', '/api/events/trending?limit=500')).status === 400);

        const popular = (await call('GET', '/api/events?sortBy=popularity&limit=50')).body?.data?.events?.map((e: any) => e.id) ?? [];
        check('Sort by popularity puts registered events first', popular.indexOf(paidEventId) !== -1 && popular.indexOf(paidEventId) < popular.indexOf(jazzId), { paid: popular.indexOf(paidEventId), jazz: popular.indexOf(jazzId) });

        const anon = (await call('GET', '/api/events/recommended')).body?.data;
        check('Signed-out visitors get popular events', anon?.basis === 'popular' && Array.isArray(anon?.events));

        // Give the attendee interests and a city, then restore what they had
        const originalPrefs = (await call('GET', '/api/user/preferences', attendee)).body?.data;
        await call('POST', '/api/user/preferences', attendee, { interests: ['music'], location: { city: 'testville', country: 'India' } });
        const forAttendee = (await call('GET', '/api/events/recommended?limit=20', attendee)).body?.data;
        const jazzPick = forAttendee?.events?.find((e: any) => e.id === jazzId);
        check('Recommendations match interests and city', forAttendee?.basis === 'personal' && jazzPick?.reasons?.includes('Matches your interest in Music') && jazzPick?.reasons?.includes('In Testville'), jazzPick?.reasons ?? forAttendee);
        check('Events already registered for aren’t recommended', !forAttendee?.events?.some((e: any) => e.id === paidEventId));
        const forOrganizer = (await call('GET', '/api/events/recommended?limit=20', organizer)).body?.data;
        check('Organizers aren’t recommended their own events', !forOrganizer?.events?.some((e: any) => createdEventIds.includes(e.id)), forOrganizer?.basis);
        if (originalPrefs?.interests?.length) {
            await call('POST', '/api/user/preferences', attendee, {
                interests: originalPrefs.interests, location: originalPrefs.location,
                notificationSettings: originalPrefs.notificationSettings, privacySettings: originalPrefs.privacySettings,
            });
        } else {
            await call('DELETE', '/api/user/preferences', attendee);
        }

        console.log('\nDeletion');
        check('Attendee cannot delete (403)', (await call('DELETE', `/api/events/${freeEventId}`, attendee)).status === 403);
    } finally {
        for (const id of createdEventIds) {
            await call('DELETE', `/api/events/${id}`, organizer);
        }
        if (createdEventIds.length) {
            const gone = await call('GET', `/api/events/${createdEventIds[0]}`);
            check('Organizer deletes events (cleanup)', gone.status === 404);
        }
        if (uploadedUrl) {
            let status = 0;
            for (let i = 0; i < 10 && status !== 400 && status !== 404; i++) {
                await new Promise((r) => setTimeout(r, 500));
                status = (await fetch(`${uploadedUrl}?check=${Date.now()}`)).status; // bypass CDN cache
            }
            check('Deleting an event deletes its uploaded image', status === 400 || status === 404, status);
        }
    }

    console.log(`\n${passed} passed, ${failures.length} failed`);
    if (failures.length) {
        console.log('Failed:\n - ' + failures.join('\n - '));
        process.exitCode = 1;
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
