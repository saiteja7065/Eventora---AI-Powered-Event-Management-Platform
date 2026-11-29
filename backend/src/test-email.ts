import { sendRegistrationConfirmation, sendOrganizerNotification, sendCancellationConfirmation } from './email.service';

/**
 * Test script to verify email sending works correctly
 * Run with: ts-node src/test-email.ts
 */

async function testEmailService() {
    console.log('🧪 Starting Email Service Test...\n');

    // Check if API key is set
    if (!process.env.RESEND_API_KEY) {
        console.error('❌ RESEND_API_KEY not found in environment variables!');
        console.log('Please set it in your .env file');
        process.exit(1);
    }

    console.log('✅ API Key found:', process.env.RESEND_API_KEY?.substring(0, 10) + '...');
    console.log('📧 FROM_EMAIL:', process.env.FROM_EMAIL || 'onboarding@resend.dev');
    console.log('');

    // Test data
    const testAttendee = {
        name: 'Test User',
        email: process.env.TEST_EMAIL || 'test@example.com', // Use your email here
    };

    const testOrganizer = {
        name: 'Event Organizer',
        email: process.env.TEST_EMAIL || 'test@example.com',
    };

    const testEvent = {
        id: 'test-event-123',
        title: 'Test Event - Email Service Verification',
        startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
        endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000), // 2 hours duration
        city: 'Test City',
        country: 'Test Country',
        ticketPrice: 0,
        capacity: 100,
    };

    try {
        // Test 1: Registration Confirmation
        console.log('📧 Test 1: Sending Registration Confirmation...');
        const result1 = await sendRegistrationConfirmation(testAttendee, testEvent, testOrganizer);
        if (result1.success) {
            console.log('✅ Registration confirmation sent successfully!');
            console.log('   Email ID:', result1.data?.id);
        } else {
            console.error('❌ Failed to send registration confirmation:', result1.error);
        }
        console.log('');

        // Wait a bit to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Test 2: Organizer Notification
        console.log('📧 Test 2: Sending Organizer Notification...');
        const result2 = await sendOrganizerNotification(testOrganizer, testAttendee, testEvent, 5);
        if (result2.success) {
            console.log('✅ Organizer notification sent successfully!');
            console.log('   Email ID:', result2.data?.id);
        } else {
            console.error('❌ Failed to send organizer notification:', result2.error);
        }
        console.log('');

        // Wait a bit
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Test 3: Cancellation Confirmation
        console.log('📧 Test 3: Sending Cancellation Confirmation...');
        const result3 = await sendCancellationConfirmation(testAttendee, testEvent);
        if (result3.success) {
            console.log('✅ Cancellation confirmation sent successfully!');
            console.log('   Email ID:', result3.data?.id);
        } else {
            console.error('❌ Failed to send cancellation confirmation:', result3.error);
        }
        console.log('');

        console.log('🎉 All tests completed!');
        console.log('');
        console.log('Next steps:');
        console.log('1. Check your email inbox (including spam folder)');
        console.log('2. Visit https://resend.com/emails to see delivery status');
        console.log('3. If using onboarding@resend.dev, make sure TEST_EMAIL matches your Resend signup email');

    } catch (error) {
        console.error('❌ Test failed with error:', error);
    }
}

// Run the test
testEmailService()
    .then(() => {
        console.log('\n✅ Test complete');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n❌ Test failed:', error);
        process.exit(1);
    });
