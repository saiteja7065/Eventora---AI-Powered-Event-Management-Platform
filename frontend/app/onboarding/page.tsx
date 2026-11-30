'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    Heart, Music, Code, Briefcase, Palette, Dumbbell,
    Coffee, GraduationCap, Heart as HeartHealth, Film,
    Users, Gift, ChevronLeft, ChevronRight, Check,
    MapPin, Globe, Bell, Mail, Loader2
} from 'lucide-react';
import { saveUserPreferences } from '@/lib/api-client';
import { CATEGORIES, CATEGORY_COLORS, type CategoryId } from '@/lib/categories';

const CATEGORY_ICONS: Record<CategoryId, typeof Code> = {
    technology: Code,
    business: Briefcase,
    'arts-culture': Palette,
    'sports-fitness': Dumbbell,
    'food-drink': Coffee,
    music: Music,
    education: GraduationCap,
    'health-wellness': HeartHealth,
    entertainment: Film,
    networking: Users,
    charity: Gift,
    lifestyle: Heart,
};

const INTEREST_CATEGORIES = CATEGORIES.map((c) => ({
    ...c,
    icon: CATEGORY_ICONS[c.id],
    color: CATEGORY_COLORS[c.id],
}));

const COUNTRIES = [
    'United States', 'United Kingdom', 'Canada', 'Australia', 'India',
    'Germany', 'France', 'Spain', 'Italy', 'Japan', 'China', 'Brazil',
    'Mexico', 'Netherlands', 'Singapore', 'UAE', 'South Africa', 'Other'
];

export default function OnboardingPage() {
    const router = useRouter();
    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Form state
    const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
    const [location, setLocation] = useState({ city: '', country: '' });
    const [notifications, setNotifications] = useState({
        email: true,
        eventReminders: true,
        weeklyDigest: false
    });

    const toggleInterest = (id: string) => {
        setSelectedInterests(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const handleNext = () => {
        if (currentStep === 1 && selectedInterests.length === 0) {
            setError('Please select at least one interest');
            return;
        }
        if (currentStep === 2 && (!location.city || !location.country)) {
            setError('Please provide your location');
            return;
        }
        setError('');
        setCurrentStep(prev => prev + 1);
    };

    const handleBack = () => {
        setError('');
        setCurrentStep(prev => prev - 1);
    };

    const handleSkip = () => {
        router.push('/events/discover');
    };

    const handleComplete = async () => {
        setLoading(true);
        setError('');

        const preferences = {
            interests: selectedInterests,
            location: location.city && location.country ? location : undefined,
            notificationSettings: notifications
        };

        const result = await saveUserPreferences(preferences);

        if (result.success) {
            router.push('/events/discover');
        } else {
            setError(result.error || 'Failed to save preferences');
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-bg-primary flex items-center justify-center py-12 px-4">

            <div className="w-full max-w-4xl relative z-10">
                {/* Progress Indicator */}
                <div className="mb-8">
                    <div className="flex items-center justify-center gap-2 mb-4">
                        {[1, 2, 3].map(step => (
                            <div key={step} className="flex items-center">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${step < currentStep ? 'bg-ink text-white' : step === currentStep ? 'bg-marigold text-ink' : 'bg-mist text-slate' }`}>
                                    {step < currentStep ? (
                                        <Check className="w-5 h-5" />
                                    ) : (
                                        <span className="font-semibold">{step}</span>
                                    )}
                                </div>
                                {step < 3 && (
                                    <div className={`w-16 h-1 mx-2 transition-all ${step < currentStep ? 'bg-ink' : 'bg-mist' }`} />
                                )}
                            </div>
                        ))}
                    </div>
                    <p className="text-center text-text-secondary">
                        Step {currentStep} of 3
                    </p>
                </div>

                <Card variant="glass">
                    <CardContent className="p-5 sm:p-8">
                        <>
                            {/* Step 1: Interests */}
                            {currentStep === 1 && (
                                <div
                                    key="step1"
                                >
                                    <h2 className="text-3xl font-bold mb-2">What are you interested in?</h2>
                                    <p className="text-text-secondary mb-6">
                                        Pick the kinds of events you’d like to see. Choose at least one.
                                    </p>

                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
                                        {INTEREST_CATEGORIES.map(category => {
                                            const Icon = category.icon;
                                            const isSelected = selectedInterests.includes(category.id);
                                            return (
                                                <button
                                                    key={category.id}
                                                    onClick={() => toggleInterest(category.id)}
                                                    className={`p-4 rounded-xl border-2 transition-all ${isSelected ? 'border-primary bg-mist scale-105' : 'border-line hover:border-ink' }`}
                                                >
                                                    <div className={`w-12 h-12 rounded-lg bg-mist flex items-center justify-center mx-auto mb-2`}>
                                                        <Icon className="w-6 h-6 text-ink" />
                                                    </div>
                                                    <p className="text-sm font-medium text-center">{category.label}</p>
                                                    {isSelected && (
                                                        <div className="mt-2 flex justify-center">
                                                            <Check className="w-4 h-4 text-primary" />
                                                        </div>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {selectedInterests.length > 0 && (
                                        <p className="text-sm text-text-secondary text-center mb-4">
                                            {selectedInterests.length} {selectedInterests.length === 1 ? 'category' : 'categories'} selected
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Step 2: Location */}
                            {currentStep === 2 && (
                                <div
                                    key="step2"
                                >
                                    <h2 className="text-3xl font-bold mb-2">Where are you located?</h2>
                                    <p className="text-text-secondary mb-6">
                                        We’ll show events in your city first.
                                    </p>

                                    <div className="max-w-md mx-auto space-y-4">
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Globe className="w-4 h-4" />
                                                Country
                                            </label>
                                            <select
                                                value={location.country}
                                                onChange={(e) => setLocation({ ...location, country: e.target.value })}
                                                className="w-full px-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink"
                                            >
                                                <option value="">Select country</option>
                                                {COUNTRIES.map(country => (
                                                    <option key={country} value={country}>{country}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <MapPin className="w-4 h-4" />
                                                City
                                            </label>
                                            <input
                                                type="text"
                                                value={location.city}
                                                onChange={(e) => setLocation({ ...location, city: e.target.value })}
                                                placeholder="Hyderabad"
                                                className="w-full px-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Step 3: Notifications */}
                            {currentStep === 3 && (
                                <div
                                    key="step3"
                                >
                                    <h2 className="text-3xl font-bold mb-2">Stay updated</h2>
                                    <p className="text-text-secondary mb-6">
                                        Choose what we email you. You can change this later.
                                    </p>

                                    <div className="max-w-md mx-auto space-y-4">
                                        <div className="p-4 rounded-lg border border-line hover:border-[#B9BDC9] transition-all">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-lg bg-mist flex items-center justify-center">
                                                        <Mail className="w-5 h-5 text-primary" />
                                                    </div>
                                                    <div>
                                                        <p className="font-medium" id="label-email">Email notifications</p>
                                                        <p className="text-sm text-text-secondary">Event updates and announcements</p>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={notifications.email}
                                                    aria-labelledby="label-email"
                                                    onClick={() => setNotifications({ ...notifications, email: !notifications.email })}
                                                    className={`relative w-12 h-7 shrink-0 rounded-full border transition-colors ${notifications.email ? 'bg-ink border-ink' : 'bg-[#D5D8E0] border-[#C4C8D2]'}`}
                                                    >
                                                        <span className={`absolute top-0.5 left-0.5 w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${notifications.email ? 'translate-x-5' : ''}`} />
                                                    </button>
                                            </div>
                                        </div>

                                        <div className="p-4 rounded-lg border border-line hover:border-[#B9BDC9] transition-all">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-lg bg-mist flex items-center justify-center">
                                                        <Bell className="w-5 h-5 text-slate" />
                                                    </div>
                                                    <div>
                                                        <p className="font-medium" id="label-eventReminders">Event reminders</p>
                                                        <p className="text-sm text-text-secondary">Get notified before events start</p>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={notifications.eventReminders}
                                                    aria-labelledby="label-eventReminders"
                                                    onClick={() => setNotifications({ ...notifications, eventReminders: !notifications.eventReminders })}
                                                    className={`relative w-12 h-7 shrink-0 rounded-full border transition-colors ${notifications.eventReminders ? 'bg-ink border-ink' : 'bg-[#D5D8E0] border-[#C4C8D2]'}`}
                                                    >
                                                        <span className={`absolute top-0.5 left-0.5 w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${notifications.eventReminders ? 'translate-x-5' : ''}`} />
                                                    </button>
                                            </div>
                                        </div>

                                        <div className="p-4 rounded-lg border border-line hover:border-[#B9BDC9] transition-all">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center">
                                                        <Mail className="w-5 h-5 text-leaf" />
                                                    </div>
                                                    <div>
                                                        <p className="font-medium" id="label-weeklyDigest">Weekly digest</p>
                                                        <p className="text-sm text-text-secondary">Curated events based on your interests</p>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={notifications.weeklyDigest}
                                                    aria-labelledby="label-weeklyDigest"
                                                    onClick={() => setNotifications({ ...notifications, weeklyDigest: !notifications.weeklyDigest })}
                                                    className={`relative w-12 h-7 shrink-0 rounded-full border transition-colors ${notifications.weeklyDigest ? 'bg-ink border-ink' : 'bg-[#D5D8E0] border-[#C4C8D2]'}`}
                                                    >
                                                        <span className={`absolute top-0.5 left-0.5 w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${notifications.weeklyDigest ? 'translate-x-5' : ''}`} />
                                                    </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>

                        {/* Error Message */}
                        {error && (
                            <div className="mt-6 p-3 bg-red-50 border border-red-200 rounded-lg">
                                <p className="text-sm text-danger">{error}</p>
                            </div>
                        )}

                        {/* Navigation Buttons */}
                        <div className="flex flex-wrap items-center justify-between gap-3 mt-8 pt-6 border-t border-line">
                            <div>
                                {currentStep > 1 && (
                                    <Button
                                        variant="ghost"
                                        onClick={handleBack}
                                        disabled={loading}
                                    >
                                        <ChevronLeft className="w-5 h-5 mr-1" />
                                        Back
                                    </Button>
                                )}
                            </div>

                            <div className="flex items-center gap-3">
                                <Button
                                    variant="ghost"
                                    onClick={handleSkip}
                                    disabled={loading}
                                >
                                    Skip for now
                                </Button>

                                {currentStep < 3 ? (
                                    <Button
                                        variant="gradient"
                                        onClick={handleNext}
                                        disabled={loading}
                                    >
                                        Next
                                        <ChevronRight className="w-5 h-5 ml-1" />
                                    </Button>
                                ) : (
                                    <Button
                                        variant="gradient"
                                        onClick={handleComplete}
                                        disabled={loading}
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                                Saving...
                                            </>
                                        ) : (
                                            <>
                                                <Check className="w-5 h-5 mr-2" />
                                                Complete
                                            </>
                                        )}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
