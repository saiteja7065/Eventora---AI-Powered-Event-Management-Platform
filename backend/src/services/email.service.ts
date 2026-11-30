import { Resend } from 'resend';
import { env } from '../config/env.js';

const APP_URL = env.frontendUrl;

// Initialize Resend only if an API key is configured
const resend: Resend | null = env.resendApiKey ? new Resend(env.resendApiKey) : null;
if (!resend) {
    console.warn('⚠️  RESEND_API_KEY not set - email notifications disabled');
}

/** Escape user-provided text before inserting it into email HTML. */
function esc(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

interface SendEmailParams {
    to: string;
    subject: string;
    html: string;
    text?: string;
}

// Base email sender
async function sendEmail({ to, subject, html, text }: SendEmailParams) {
    // If Resend is not configured, skip email sending
    if (!resend) {
        console.log(`📧 Email skipped (no API key): ${subject} to ${to}`);
        return { success: false, error: 'Email service not configured' };
    }

    try {
        const data = await resend.emails.send({
            from: `${env.fromName} <${env.fromEmail}>`,
            to: [to],
            subject,
            html,
            text: text || stripHtml(html),
        });

        console.log(`✅ Email sent to ${to}: ${subject}`);
        return { success: true, data };
    } catch (error: any) {
        console.error(`❌ Failed to send email to ${to}:`, error.message);
        return { success: false, error: error.message };
    }
}

// Strip HTML for plain text fallback
function stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

// Format date for emails
function formatEventDate(date: Date | string): string {
    const d = new Date(date);
    return d.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

// Format time for emails
function formatEventTime(date: Date | string): string {
    const d = new Date(date);
    return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    });
}

/**
 * Send registration confirmation email to attendee
 */
export async function sendRegistrationConfirmation(
    attendee: { name: string; email: string },
    event: any,
    organizer: { name: string; email: string },
    ticketNumber?: string
) {
    const eventUrl = `${APP_URL}/events/${event.id}`;
    const cancelUrl = `${APP_URL}/my-registrations`;

    const subject = `You're registered for ${event.title}! 🎉`;

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Registration Confirmation</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
    <div style="max-width: 600px; margin: 0 auto; padding: 20px; background-color: #0a0f1e;">
        <!-- Header -->
        <div style="text-align: center; padding: 30px 0;">
            <h1 style="color: #00d4ff; margin: 0; font-size: 32px;">🎉 You're Registered!</h1>
        </div>

        <!-- Event Card -->
        <div style="background: linear-gradient(135deg, #00d4ff 0%, #7b2ff7 100%); 
                    padding: 30px; border-radius: 16px; margin: 20px 0;">
            <h2 style="color: white; margin: 0 0 15px 0; font-size: 24px;">${esc(event.title)}</h2>
            <div style="color: rgba(255, 255, 255, 0.9); font-size: 16px; line-height: 1.8;">
                <p style="margin: 8px 0;">📅 ${formatEventDate(event.startTime)}</p>
                <p style="margin: 8px 0;">⏰ ${formatEventTime(event.startTime)}</p>
                <p style="margin: 8px 0;">📍 ${esc(event.city)}, ${esc(event.country)}</p>
                ${event.ticketPrice === 0 ? '<p style="margin: 8px 0;">💰 FREE</p>' : `<p style="margin: 8px 0;">💰 ₹${esc(event.ticketPrice)}</p>`}
            </div>
        </div>

        <!-- Content -->
        <div style="background: rgba(255, 255, 255, 0.05); padding: 25px; border-radius: 12px; margin: 20px 0;">
            <h3 style="color: #00d4ff; margin: 0 0 15px 0;">Hi ${esc(attendee.name)}! 👋</h3>
            <p style="color: rgba(255, 255, 255, 0.8); line-height: 1.6; margin: 0 0 15px 0;">
                Great news! You're all set for <strong style="color: white;">${esc(event.title)}</strong>.
            </p>
            
            <h3 style="color: #00d4ff; margin: 20px 0 15px 0;">Your ticket</h3>
            ${ticketNumber ? `<p style="color: white; font-size: 22px; font-weight: bold; letter-spacing: 1px; margin: 0 0 10px 0;">${esc(ticketNumber)}</p>` : ''}
            <p style="color: rgba(255, 255, 255, 0.8); line-height: 1.6; margin: 0;">
                Open <strong style="color: white;">My tickets</strong> on Eventora to show the QR code at the entrance.
                If plans change, you can cancel from the same page.
            </p>
        </div>

        <!-- Organizer Info -->
        <div style="background: rgba(255, 255, 255, 0.05); padding: 20px; border-radius: 12px; margin: 20px 0;">
            <h3 style="color: #00d4ff; margin: 0 0 10px 0; font-size: 16px;">Organized By</h3>
            <p style="color: rgba(255, 255, 255, 0.8); margin: 5px 0;">
                <strong style="color: white;">${esc(organizer.name)}</strong>
            </p>
            <p style="color: rgba(255, 255, 255, 0.6); margin: 5px 0; font-size: 14px;">${esc(organizer.email)}</p>
        </div>

        <!-- Action Buttons -->
        <div style="text-align: center; padding: 30px 0;">
            <a href="${eventUrl}" 
               style="display: inline-block; background: linear-gradient(135deg, #00d4ff 0%, #7b2ff7 100%); 
                      color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; 
                      font-weight: 600; font-size: 16px; margin: 10px;">
                View Event Details
            </a>
            <br>
            <a href="${cancelUrl}" 
               style="color: #999; font-size: 14px; text-decoration: none; display: inline-block; margin-top: 15px;">
                Open My tickets
            </a>
        </div>

        <!-- Footer -->
        <div style="text-align: center; padding: 20px 0; border-top: 1px solid rgba(255, 255, 255, 0.1);">
            <p style="color: rgba(255, 255, 255, 0.6); font-size: 14px; margin: 5px 0;">
                Sent by Eventora - AI-Powered Event Management
            </p>
            <p style="color: rgba(255, 255, 255, 0.4); font-size: 12px; margin: 5px 0;">
                You received this email because you registered for an event on Eventora.
            </p>
        </div>
    </div>
</body>
</html>
    `;

    return sendEmail({ to: attendee.email, subject, html });
}

/**
 * Send notification to organizer about new registration
 */
export async function sendOrganizerNotification(
    organizer: { name: string; email: string },
    attendee: { name: string; email: string },
    event: any,
    currentCount: number
) {
    const eventUrl = `${APP_URL}/events/${event.id}`;
    const subject = `New registration for ${event.title}`;

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Registration</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
    <div style="max-width: 600px; margin: 0 auto; padding: 20px; background-color: #0a0f1e;">
        <!-- Header -->
        <div style="text-align: center; padding: 30px 0;">
            <h1 style="color: #00d4ff; margin: 0; font-size: 28px;">🎊 New Registration!</h1>
        </div>

        <!-- Content -->
        <div style="background: rgba(255, 255, 255, 0.05); padding: 25px; border-radius: 12px; margin: 20px 0;">
            <p style="color: rgba(255, 255, 255, 0.8); line-height: 1.6; margin: 0 0 15px 0;">
                Hi ${esc(organizer.name)},
            </p>
            <p style="color: rgba(255, 255, 255, 0.8); line-height: 1.6; margin: 0 0 15px 0;">
                Someone just registered for your event <strong style="color: white;">${esc(event.title)}</strong>!
            </p>
        </div>

        <!-- Attendee Info -->
        <div style="background: linear-gradient(135deg, #00d4ff 0%, #7b2ff7 100%); 
                    padding: 25px; border-radius: 12px; margin: 20px 0;">
            <h3 style="color: white; margin: 0 0 15px 0; font-size: 18px;">New Attendee</h3>
            <p style="color: rgba(255, 255, 255, 0.9); margin: 8px 0; font-size: 16px;">
                <strong>Name:</strong> ${esc(attendee.name)}
            </p>
            <p style="color: rgba(255, 255, 255, 0.9); margin: 8px 0; font-size: 16px;">
                <strong>Email:</strong> ${esc(attendee.email)}
            </p>
            <p style="color: rgba(255, 255, 255, 0.9); margin: 8px 0; font-size: 16px;">
                <strong>Registered:</strong> ${new Date().toLocaleString()}
            </p>
        </div>

        <!-- Stats -->
        <div style="background: rgba(255, 255, 255, 0.05); padding: 20px; border-radius: 12px; margin: 20px 0; text-align: center;">
            <h3 style="color: #00d4ff; margin: 0 0 10px 0;">Current Registrations</h3>
            <p style="color: white; font-size: 32px; font-weight: bold; margin: 10px 0;">
                ${currentCount}${event.capacity ? ` / ${event.capacity}` : ''}
            </p>
            <p style="color: rgba(255, 255, 255, 0.6); margin: 0;">attendees registered</p>
        </div>

        <!-- Action Button -->
        <div style="text-align: center; padding: 20px 0;">
            <a href="${eventUrl}" 
               style="display: inline-block; background: linear-gradient(135deg, #00d4ff 0%, #7b2ff7 100%); 
                      color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; 
                      font-weight: 600; font-size: 16px;">
                View All Attendees
            </a>
        </div>

        <!-- Footer -->
        <div style="text-align: center; padding: 20px 0; border-top: 1px solid rgba(255, 255, 255, 0.1);">
            <p style="color: rgba(255, 255, 255, 0.6); font-size: 14px; margin: 5px 0;">
                Eventora - Event Management Made Easy
            </p>
        </div>
    </div>
</body>
</html>
    `;

    return sendEmail({ to: organizer.email, subject, html });
}

/**
 * Send cancellation confirmation email
 */
export async function sendCancellationConfirmation(
    attendee: { name: string; email: string },
    event: any
) {
    const eventUrl = `${APP_URL}/events/${event.id}`;
    const discoverUrl = `${APP_URL}/events/discover`;

    const subject = `Registration cancelled for ${event.title}`;

    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Registration Cancelled</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
    <div style="max-width: 600px; margin: 0 auto; padding: 20px; background-color: #0a0f1e;">
        <!-- Header -->
        <div style="text-align: center; padding: 30px 0;">
            <h1 style="color: #00d4ff; margin: 0; font-size: 28px;">Registration Cancelled</h1>
        </div>

        <!-- Content -->
        <div style="background: rgba(255, 255, 255, 0.05); padding: 25px; border-radius: 12px; margin: 20px 0;">
            <p style="color: rgba(255, 255, 255, 0.8); line-height: 1.6; margin: 0 0 15px 0;">
                Hi ${esc(attendee.name)},
            </p>
            <p style="color: rgba(255, 255, 255, 0.8); line-height: 1.6; margin: 0 0 15px 0;">
                Your registration for <strong style="color: white;">${esc(event.title)}</strong> has been cancelled.
            </p>
            <p style="color: rgba(255, 255, 255, 0.6); line-height: 1.6; margin: 0;">
                Changed your mind? You can register again anytime!
            </p>
        </div>

        <!-- Event Info -->
        <div style="background: rgba(255, 255, 255, 0.05); padding: 20px; border-radius: 12px; margin: 20px 0;">
            <h3 style="color: #00d4ff; margin: 0 0 15px 0; font-size: 18px;">${esc(event.title)}</h3>
            <p style="color: rgba(255, 255, 255, 0.7); margin: 5px 0;">
                📅 ${formatEventDate(event.startTime)}
            </p>
            <p style="color: rgba(255, 255, 255, 0.7); margin: 5px 0;">
                ⏰ ${formatEventTime(event.startTime)}
            </p>
        </div>

        <!-- Action Buttons -->
        <div style="text-align: center; padding: 30px 0;">
            <a href="${eventUrl}" 
               style="display: inline-block; background: linear-gradient(135deg, #00d4ff 0%, #7b2ff7 100%); 
                      color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; 
                      font-weight: 600; font-size: 16px; margin: 10px;">
                View Event Again
            </a>
            <br>
            <a href="${discoverUrl}" 
               style="color: #999; font-size: 14px; text-decoration: none; display: inline-block; margin-top: 15px;">
                Discover Other Events
            </a>
        </div>

        <!-- Footer -->
        <div style="text-align: center; padding: 20px 0; border-top: 1px solid rgba(255, 255, 255, 0.1);">
            <p style="color: rgba(255, 255, 255, 0.6); font-size: 14px; margin: 5px 0;">
                Eventora - AI-Powered Event Management
            </p>
        </div>
    </div>
</body>
</html>
    `;

    return sendEmail({ to: attendee.email, subject, html });
}
