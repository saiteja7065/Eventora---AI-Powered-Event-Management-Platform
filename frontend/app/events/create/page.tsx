'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Calendar, MapPin, Users, IndianRupee, AlertCircle, Upload, ArrowLeft, Globe } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { generateEventFromPrompt, createEvent, uploadEventImage, type CreateEventRequest } from '@/lib/api-client';
import Link from 'next/link';
import AppHeader from '@/components/layout/AppHeader';
import CategoryPicker from '@/components/CategoryPicker';
import { toLocalInputValue } from '@/lib/utils';

// Cover image selection: values >= 0 are Unsplash image indexes
const AI_BANNER = -1;
const UPLOADED_IMAGE = -2;

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB

function validateImageFile(file: File): string | null {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return 'Only JPEG, PNG, and WebP images are allowed';
    if (file.size > MAX_IMAGE_SIZE) return 'Image size must be less than 5MB';
    return null;
}

export default function CreateEventPage() {
    const { user } = useAuth();
    const router = useRouter();

    // Mode state
    const [creationMode, setCreationMode] = useState<'ai' | 'manual'>('ai');

    // AI mode state
    const [prompt, setPrompt] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatedEvent, setGeneratedEvent] = useState<any>(null);
    const [selectedImageIndex, setSelectedImageIndex] = useState(0);
    const [aiCategories, setAiCategories] = useState<string[]>([]);
    const [aiUploadedImage, setAiUploadedImage] = useState<{ file: File; preview: string } | null>(null);

    // Manual mode state
    const [manualFormData, setManualFormData] = useState({
        title: '',
        description: '',
        categories: [] as string[],
        city: '',
        country: '',
        locationType: 'physical' as 'physical' | 'virtual' | 'hybrid',
        startTime: '',
        capacity: '',
        ticketPrice: '0',
        uploadedImage: null as File | null,
        uploadedImagePreview: '' as string
    });
    const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

    // Shared state
    const [isCreating, setIsCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const examplePrompts = [
        "Tech meetup in Bengaluru about AI agents",
        "Charity 5K run in Hyderabad for animal shelters",
        "Online yoga class for beginners on Sunday morning",
        "Indie music night in Pune with three local bands",
    ];

    const handleGenerate = async () => {
        if (!prompt.trim()) return;

        setIsGenerating(true);
        setError(null);

        try {
            const response = await generateEventFromPrompt(prompt);

            if (response.success && response.data) {
                setGeneratedEvent(response.data);
                setAiCategories(response.data.categories);
                setAiUploadedImage(null);
                // Pre-select AI banner if available, otherwise first Unsplash image, otherwise upload
                setSelectedImageIndex(
                    response.data.aiGeneratedBanner ? AI_BANNER
                        : response.data.coverImages.length > 0 ? 0
                            : UPLOADED_IMAGE
                );
            } else {
                setError(response.error || 'Failed to generate event. Please try again.');
            }
        } catch (err: any) {
            setError(err.message || 'An unexpected error occurred.');
        } finally {
            setIsGenerating(false);
        }
    };

    const handleCreateEvent = async () => {
        if (!generatedEvent || !user) {
            setError('You must be logged in to create an event');
            return;
        }

        setIsCreating(true);
        setError(null);

        try {
            const form = document.getElementById('event-form') as HTMLFormElement;
            const formData = new FormData(form);

            const startTimeValue = formData.get('startTime') as string;
            const city = (formData.get('city') as string)?.trim();
            const country = (formData.get('country') as string)?.trim();

            if (!startTimeValue) throw new Error('Please choose a start date and time');
            const startDate = new Date(startTimeValue);
            if (startDate <= new Date()) throw new Error('Event must start in the future');
            if (!city || !country) throw new Error('Please enter both city and country');
            if (aiCategories.length === 0) throw new Error('Select at least one category');

            // Resolve the selected cover image
            let coverImage: CreateEventRequest['coverImage'];
            if (selectedImageIndex === AI_BANNER && generatedEvent.aiGeneratedBanner) {
                coverImage = {
                    url: `data:image/png;base64,${generatedEvent.aiGeneratedBanner.imageData}`,
                    alt: 'AI Generated Banner',
                    photographer: 'HuggingFace AI',
                    source: 'huggingface-sdxl',
                };
            } else if (selectedImageIndex === UPLOADED_IMAGE) {
                if (!aiUploadedImage) throw new Error('Please upload a cover image');
                const uploadResult = await uploadEventImage(aiUploadedImage.file);
                if (!uploadResult.success || !uploadResult.data) {
                    throw new Error(uploadResult.error || 'Failed to upload image');
                }
                coverImage = { url: uploadResult.data.url, alt: formData.get('title') as string, source: 'upload' };
            } else {
                const selectedImage = generatedEvent.coverImages[selectedImageIndex];
                if (!selectedImage) throw new Error('Please choose a cover image');
                coverImage = {
                    url: selectedImage.url,
                    alt: selectedImage.alt,
                    photographer: selectedImage.photographer,
                    photographerUrl: selectedImage.photographerUrl,
                    downloadUrl: selectedImage.downloadUrl,
                    source: 'unsplash',
                };
            }

            // End time = start + AI-estimated duration
            const durationHours = generatedEvent.estimatedDuration || 2;
            const endDate = new Date(startDate.getTime() + durationHours * 60 * 60 * 1000);

            await createEvent({
                title: formData.get('title') as string,
                description: formData.get('description') as string,
                categories: aiCategories,
                coverImage,
                locationType: generatedEvent.suggestedLocation.locationType,
                city,
                country,
                startTime: startDate.toISOString(),
                endTime: endDate.toISOString(),
                capacity: parseInt(formData.get('capacity') as string) || undefined,
                ticketPrice: parseFloat(formData.get('ticketPrice') as string) || 0,
            });

            router.push('/dashboard');
        } catch (err: any) {
            setError(err.message || 'Failed to create event');
        } finally {
            setIsCreating(false);
        }
    };

    const validateManualForm = (): boolean => {
        const errors: Record<string, string> = {};

        // Required fields
        if (!manualFormData.title.trim()) {
            errors.title = 'Event title is required';
        }
        if (!manualFormData.description.trim()) {
            errors.description = 'Event description is required';
        }
        if (manualFormData.categories.length === 0) {
            errors.categories = 'At least one category is required';
        }
        if (!manualFormData.city.trim()) {
            errors.city = 'City is required';
        }
        if (!manualFormData.country.trim()) {
            errors.country = 'Country is required';
        }
        if (!manualFormData.startTime) {
            errors.startTime = 'Start date and time is required';
        }
        if (!manualFormData.uploadedImage) {
            errors.uploadedImage = 'Event banner image is required';
        }

        // Validate image file
        if (manualFormData.uploadedImage) {
            const imageError = validateImageFile(manualFormData.uploadedImage);
            if (imageError) errors.uploadedImage = imageError;
        }

        // Validate start time is in the future
        if (manualFormData.startTime) {
            const startDate = new Date(manualFormData.startTime);
            if (startDate <= new Date()) {
                errors.startTime = 'Event must start in the future';
            }
        }

        // Validate capacity
        if (manualFormData.capacity && parseInt(manualFormData.capacity) <= 0) {
            errors.capacity = 'Capacity must be greater than 0';
        }

        // Validate ticket price
        if (parseFloat(manualFormData.ticketPrice) < 0) {
            errors.ticketPrice = 'Ticket price cannot be negative';
        }

        setValidationErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleManualEventCreate = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!user) {
            setError('You must be logged in to create an event');
            return;
        }

        // Validate form
        if (!validateManualForm()) {
            setError('Please fix the form errors before submitting');
            return;
        }

        setIsCreating(true);
        setError(null);

        try {
            // Upload image first
            const uploadResult = await uploadEventImage(manualFormData.uploadedImage!);

            if (!uploadResult.success || !uploadResult.data) {
                throw new Error(uploadResult.error || 'Failed to upload image');
            }

            // Calculate end time (2 hours after start by default)
            const startDate = new Date(manualFormData.startTime);
            const endDate = new Date(startDate);
            endDate.setHours(endDate.getHours() + 2);

            // Create event data
            const eventData = {
                title: manualFormData.title,
                description: manualFormData.description,
                categories: manualFormData.categories,
                coverImage: {
                    url: uploadResult.data.url,
                    alt: manualFormData.title,
                    source: 'upload' as const
                },
                locationType: manualFormData.locationType,
                city: manualFormData.city,
                country: manualFormData.country,
                startTime: startDate.toISOString(),
                endTime: endDate.toISOString(),
                capacity: manualFormData.capacity ? parseInt(manualFormData.capacity) : undefined,
                ticketPrice: parseFloat(manualFormData.ticketPrice),
            };

            await createEvent(eventData);

            // Success! Redirect to dashboard
            router.push('/dashboard');
        } catch (err: any) {
            setError(err.message || 'Failed to create event');
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <div className="min-h-screen bg-bg-primary pb-16">
            <AppHeader />

            <div className="max-w-[1000px] mx-auto px-6 pt-8">
                {/* Back Button */}
                <div className="mb-6">
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center text-text-secondary hover:text-primary transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to my events
                    </Link>
                </div>

                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-[34px] sm:text-[44px] leading-[1.1] font-bold tracking-[-0.025em]">Create an event</h1>
                    <p className="mt-2 text-[17px] text-slate max-w-[60ch]">
                        Describe it in a sentence and we’ll draft the details, or fill them in yourself.
                    </p>
                </div>

                {/* Mode toggle */}
                <div role="tablist" aria-label="How to create the event" className="mb-8 flex gap-1 border-b border-line">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={creationMode === 'ai'}
                        onClick={() => setCreationMode('ai')}
                        className={`px-4 h-11 -mb-px border-b-[3px] ${creationMode === 'ai' ? 'border-marigold font-semibold text-ink' : 'border-transparent text-slate hover:text-ink'}`}
                    >
                        Draft with AI
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={creationMode === 'manual'}
                        onClick={() => setCreationMode('manual')}
                        className={`px-4 h-11 -mb-px border-b-[3px] ${creationMode === 'manual' ? 'border-marigold font-semibold text-ink' : 'border-transparent text-slate hover:text-ink'}`}
                    >
                        Fill in manually
                    </button>
                </div>

                {/* AI Prompt Input */}
                {creationMode === 'ai' && (
                    <div
                    >

                        <Card variant="glass" className="mb-8">
                            <CardHeader>
                                <CardTitle>
                                    <label htmlFor="ai-prompt">Describe your event</label>
                                </CardTitle>
                                <CardDescription>
                                    Mention what it is, where and roughly when. You can edit everything afterwards.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    {/* Textarea */}
                                    <div className="relative">
                                        <textarea
                                            id="ai-prompt"
                                            maxLength={500}
                                            value={prompt}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            placeholder="Weekend AI hackathon in Hyderabad for college students"
                                            className="w-full h-32 px-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink placeholder:text-text-muted resize-none"
                                            disabled={isGenerating}
                                        />
                                        <div className="absolute bottom-3 right-3 text-xs text-text-muted">
                                            {prompt.length}/500
                                        </div>
                                    </div>

                                    {/* Example Prompts */}
                                    <div className="flex flex-wrap gap-2">
                                        <span className="text-sm text-slate self-center">Examples:</span>
                                        {examplePrompts.map((example, index) => (
                                            <button
                                                key={index}
                                                type="button"
                                                onClick={() => setPrompt(example)}
                                                className="text-sm px-3 py-1 rounded-full border border-line bg-white hover:bg-mist text-slate hover:text-ink"
                                                disabled={isGenerating}
                                            >
                                                {example}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Generate Button */}
                                    <Button
                                        size="lg"
                                        className="w-full sm:w-auto"
                                        onClick={handleGenerate}
                                        disabled={!prompt.trim() || isGenerating}
                                    >
                                        {isGenerating ? (
                                            <>
                                                <Loader2 className="w-5 h-5 animate-spin" />
                                                Drafting your event…
                                            </>
                                        ) : (
'Draft event'
                                        )}
                                    </Button>

                                    {/* Error Message */}
                                    {error && !generatedEvent && (
                                        <div className="flex items-start gap-2 p-4 bg-red-50 border border-red-200 rounded-lg">
                                            <AlertCircle className="w-5 h-5 text-danger flex-shrink-0 mt-0.5" />
                                            <div className="flex-1">
                                                <p className="text-sm text-danger font-medium">Error</p>
                                                <p className="text-xs text-danger mt-1">{error}</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Generated Event Preview */}
                {generatedEvent && (
                    <div
                        className="space-y-6"
                    >
                        {/* Cover Images Selection */}
                        <Card variant="glass">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        Cover image
                                    </CardTitle>
                                    <CardDescription>
                                        {generatedEvent.aiGeneratedBanner
                                            ? 'AI-generated banner available, plus curated Unsplash images'
                                            : generatedEvent.coverImages.length > 0
                                                ? 'Select from AI-curated images or upload your own'
                                                : 'No matching stock photos found. Upload your own cover image.'}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                        {/* AI Generated Banner - Show first if available */}
                                        {generatedEvent.aiGeneratedBanner && (
                                            <button
                                                key="ai-banner"
                                                type="button"
                                                onClick={() => setSelectedImageIndex(AI_BANNER)}
                                                className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${selectedImageIndex === AI_BANNER ? 'border-primary ring-2 ring-ink/20' : 'border-line hover:border-[#B9BDC9]' }`}
                                            >
                                                <img
                                                    src={`data:image/png;base64,${generatedEvent.aiGeneratedBanner.imageData}`}
                                                    alt="AI Generated Banner"
                                                    className="w-full h-full object-cover"
                                                />
                                                {selectedImageIndex === AI_BANNER && (
                                                    <div className="absolute inset-0 bg-mist flex items-center justify-center">
                                                        <div className="bg-primary rounded-full p-2">
                                                            <svg className="w-4 h-4 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="absolute top-2 left-2">
                                                    <span className="px-2 py-1 rounded-full text-xs font-semibold text-ink flex items-center gap-1 bg-ink">
                                                        AI image
                                                    </span>
                                                </div>
                                            </button>
                                        )}

                                        {/* Unsplash Images */}
                                        {generatedEvent.coverImages.map((image: any, index: number) => (
                                            <button
                                                key={image.id}
                                                type="button"
                                                onClick={() => setSelectedImageIndex(index)}
                                                className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${selectedImageIndex === index ? 'border-primary ring-2 ring-ink/20' : 'border-line hover:border-[#B9BDC9]' }`}
                                            >
                                                <img
                                                    src={image.thumb}
                                                    alt={image.alt}
                                                    className="w-full h-full object-cover"
                                                />
                                                {selectedImageIndex === index && (
                                                    <div className="absolute inset-0 bg-mist flex items-center justify-center">
                                                        <div className="bg-primary rounded-full p-2">
                                                            <svg className="w-4 h-4 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2">
                                                    <p className="text-xs text-white/90">{image.photographer} on Unsplash</p>
                                                </div>
                                            </button>
                                        ))}
                                        {/* Upload your own */}
                                        <label
                                            htmlFor="ai-image-upload"
                                            className={`relative aspect-video rounded-lg overflow-hidden border-2 border-dashed cursor-pointer transition-all flex items-center justify-center ${selectedImageIndex === UPLOADED_IMAGE ? 'border-primary ring-2 ring-ink/20' : 'border-line hover:border-[#B9BDC9]' }`}
                                        >
                                            <input
                                                id="ai-image-upload"
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (!file) return;
                                                    const imageError = validateImageFile(file);
                                                    if (imageError) {
                                                        setError(imageError);
                                                        return;
                                                    }
                                                    setError(null);
                                                    setAiUploadedImage({ file, preview: URL.createObjectURL(file) });
                                                    setSelectedImageIndex(UPLOADED_IMAGE);
                                                }}
                                            />
                                            {aiUploadedImage ? (
                                                <img src={aiUploadedImage.preview} alt="Uploaded cover" className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="text-center text-text-secondary">
                                                    <Upload className="w-6 h-6 mx-auto mb-1" />
                                                    <span className="text-xs">Upload your own</span>
                                                </div>
                                            )}
                                        </label>
                                    </div>
                                </CardContent>
                        </Card>

                        {/* Event Details Form */}
                        <form id="event-form">
                            <Card variant="glass">
                                <CardHeader>
                                    <CardTitle className="flex items-center justify-between">
                                        <span>Event details</span>
                                        <span className="text-sm font-normal text-slate">Drafted by AI. Check before publishing.</span>
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    {/* Title */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">Title</label>
                                        <input
                                            type="text"
                                            name="title"
                                            defaultValue={generatedEvent.title}
                                            required
                                            className="w-full px-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink text-xl font-bold"
                                        />
                                    </div>

                                    {/* Description */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">Description</label>
                                        <textarea
                                            name="description"
                                            defaultValue={generatedEvent.description}
                                            required
                                            className="w-full px-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink h-32 resize-none"
                                        />
                                    </div>

                                    {/* Categories */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">Categories</label>
                                        <CategoryPicker value={aiCategories} onChange={setAiCategories} />
                                    </div>

                                    {/* Quick Form */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-line">
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <MapPin className="w-4 h-4" />
                                                City
                                            </label>
                                            <input
                                                type="text"
                                                name="city"
                                                placeholder="Hyderabad"
                                                defaultValue={generatedEvent.suggestedLocation.city}
                                                required
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Globe className="w-4 h-4" />
                                                Country
                                            </label>
                                            <input
                                                type="text"
                                                name="country"
                                                placeholder="India"
                                                defaultValue={generatedEvent.suggestedLocation.country}
                                                required
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Calendar className="w-4 h-4" />
                                                Starts
                                            </label>
                                            <input
                                                type="datetime-local"
                                                name="startTime"
                                                defaultValue={toLocalInputValue(generatedEvent.suggestedDate)}
                                                required
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Users className="w-4 h-4" />
                                                Capacity
                                            </label>
                                            <input
                                                type="number"
                                                name="capacity"
                                                placeholder="100"
                                                defaultValue={generatedEvent.suggestedCapacity || ''}
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <IndianRupee className="w-4 h-4" />
                                                Ticket Price (₹)
                                            </label>
                                            <input
                                                type="number"
                                                name="ticketPrice"
                                                placeholder="0 for a free event"
                                                defaultValue="0"
                                                step="0.01"
                                                min="0"
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                    </div>

                                    {/* Error Message (shown next to the submit button) */}
                                    {error && (
                                        <div className="flex items-start gap-2 p-4 bg-red-50 border border-red-200 rounded-lg" role="alert">
                                            <AlertCircle className="w-5 h-5 text-danger flex-shrink-0 mt-0.5" />
                                            <p className="text-sm text-danger">{error}</p>
                                        </div>
                                    )}

                                    {/* Action Buttons */}
                                    <div className="flex gap-3 pt-4">
                                        <Button
                                            type="button"
                                            variant="default"
                                            size="lg"
                                            className="flex-1"
                                            onClick={handleCreateEvent}
                                            disabled={isCreating}
                                        >
                                            {isCreating ? (
                                                <>
                                                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                                    Publishing…
                                                </>
                                            ) : (
                                                'Publish event'
                                            )}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="lg"
                                            onClick={() => setGeneratedEvent(null)}
                                            disabled={isCreating}
                                        >
                                            Start over
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </form>
                    </div>
                )}

                {/* Manual Creation Form */}
                {creationMode === 'manual' && (
                    <div
                    >
                        <Card variant="glass">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    Event details
                                </CardTitle>
                                <CardDescription>
                                    Fields marked * are required.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleManualEventCreate} className="space-y-6">
                                    {/* Title */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">
                                            Title *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={manualFormData.title}
                                            onChange={(e) => {
                                                setManualFormData({ ...manualFormData, title: e.target.value });
                                                if (validationErrors.title) {
                                                    setValidationErrors({ ...validationErrors, title: '' });
                                                }
                                            }}
                                            placeholder="Indie Music Night"
                                            className={`w-full px-4 py-3 bg-white border rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink ${validationErrors.title ? 'border-danger' : 'border-line' }`}
                                        />
                                        {validationErrors.title && (
                                            <p className="text-danger text-sm mt-1">{validationErrors.title}</p>
                                        )}
                                    </div>

                                    {/* Description */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">
                                            Description *
                                        </label>
                                        <textarea
                                            required
                                            value={manualFormData.description}
                                            onChange={(e) => setManualFormData({ ...manualFormData, description: e.target.value })}
                                            placeholder="What will people do, learn or enjoy?"
                                            rows={4}
                                            className="w-full px-4 py-3 bg-white border border-line rounded-lg focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-all text-ink resize-none"
                                        />
                                    </div>

                                    {/* Categories */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">
                                            Categories *
                                        </label>
                                        <CategoryPicker
                                            value={manualFormData.categories}
                                            onChange={(categories) => setManualFormData({ ...manualFormData, categories })}
                                            error={validationErrors.categories}
                                        />
                                    </div>

                                    {/* Location & Date Row */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <MapPin className="w-4 h-4" />
                                                City *
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={manualFormData.city}
                                                onChange={(e) => setManualFormData({ ...manualFormData, city: e.target.value })}
                                                placeholder="Hyderabad"
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block">
                                                Country *
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={manualFormData.country}
                                                onChange={(e) => setManualFormData({ ...manualFormData, country: e.target.value })}
                                                placeholder="India"
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                    </div>

                                    {/* Format */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">
                                            Format *
                                        </label>
                                        <div className="flex gap-3">
                                            {(['physical', 'virtual', 'hybrid'] as const).map((type) => (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    onClick={() => setManualFormData({ ...manualFormData, locationType: type })}
                                                    className={`px-4 py-2 rounded-lg capitalize transition-all ${manualFormData.locationType === type ? 'bg-primary text-white' : 'glass text-text-secondary hover:text-ink' }`}
                                                >
                                                    {type}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Date & Time Row */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Calendar className="w-4 h-4" />
                                                Starts *
                                            </label>
                                            <input
                                                type="datetime-local"
                                                required
                                                value={manualFormData.startTime}
                                                onChange={(e) => setManualFormData({ ...manualFormData, startTime: e.target.value })}
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Users className="w-4 h-4" />
                                                Capacity
                                            </label>
                                            <input
                                                type="number"
                                                value={manualFormData.capacity}
                                                onChange={(e) => setManualFormData({ ...manualFormData, capacity: e.target.value })}
                                                placeholder="100"
                                                min="1"
                                                className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                            />
                                        </div>
                                    </div>

                                    {/* Ticket Price */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                            <IndianRupee className="w-4 h-4" />
                                            Ticket Price (₹)
                                        </label>
                                        <input
                                            type="number"
                                            value={manualFormData.ticketPrice}
                                            onChange={(e) => setManualFormData({ ...manualFormData, ticketPrice: e.target.value })}
                                            placeholder="0 for a free event"
                                            min="0"
                                            step="0.01"
                                            className="w-full px-4 py-2 bg-white border border-line rounded-lg focus:outline-none focus:border-ink text-ink"
                                        />
                                    </div>

                                    {/* Image Upload */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                            <Upload className="w-4 h-4" />
                                            Cover image *
                                        </label>
                                        <div className={`border-2 border-dashed rounded-lg p-8 text-center hover:border-ink transition-all cursor-pointer ${validationErrors.uploadedImage ? 'border-danger' : 'border-line' }`}>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                required
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) {
                                                        setManualFormData({
                                                            ...manualFormData,
                                                            uploadedImage: file,
                                                            uploadedImagePreview: URL.createObjectURL(file)
                                                        });
                                                        if (validationErrors.uploadedImage) {
                                                            setValidationErrors({ ...validationErrors, uploadedImage: '' });
                                                        }
                                                    }
                                                }}
                                                className="hidden"
                                                id="image-upload"
                                            />
                                            <label htmlFor="image-upload" className="cursor-pointer">
                                                {manualFormData.uploadedImagePreview ? (
                                                    <div>
                                                        <img
                                                            src={manualFormData.uploadedImagePreview}
                                                            alt="Preview"
                                                            className="max-h-48 mx-auto rounded-lg mb-2"
                                                        />
                                                        <p className="text-sm text-primary">Click to change image</p>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        <Upload className="w-12 h-12 mx-auto text-text-secondary mb-2" />
                                                        <p className="text-text-secondary mb-1">Click to upload or drag and drop</p>
                                                        <p className="text-xs text-text-muted">PNG, JPG up to 5MB</p>
                                                    </div>
                                                )}
                                            </label>
                                        </div>
                                        {validationErrors.uploadedImage && (
                                            <p className="text-danger text-sm mt-1">{validationErrors.uploadedImage}</p>
                                        )}
                                    </div>

                                    {/* Error Message */}
                                    {error && (
                                        <div className="flex items-start gap-2 p-4 bg-red-50 border border-red-200 rounded-lg">
                                            <AlertCircle className="w-5 h-5 text-danger flex-shrink-0 mt-0.5" />
                                            <div className="flex-1">
                                                <p className="text-sm text-danger font-medium">Error</p>
                                                <p className="text-xs text-danger mt-1">{error}</p>
                                            </div>
                                        </div>
                                    )}

                                    {/* Submit Button */}
                                    <div className="flex gap-3 pt-4">
                                        <Button
                                            type="submit"
                                            variant="default"
                                            size="lg"
                                            className="flex-1"
                                            disabled={isCreating}
                                        >
                                            {isCreating ? (
                                                <>
                                                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                                    Publishing…
                                                </>
                                            ) : (
                                                'Publish event'
                                            )}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    </div>
                )}
            </div>
        </div>
    );
}
