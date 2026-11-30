'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Sparkles, Wand2, Loader2, Image as ImageIcon, Calendar, MapPin, Users, IndianRupee, AlertCircle, Edit3, Upload, ArrowLeft, Globe } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { generateEventFromPrompt, createEvent, uploadEventImage, type CreateEventRequest } from '@/lib/api-client';
import Link from 'next/link';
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
        "Tech conference in San Francisco about AI and web development",
        "Charity run for local animal shelter in Central Park",
        "Virtual yoga and meditation retreat for beginners",
        "Music festival featuring indie rock bands in Austin",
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
        <div className="min-h-screen bg-bg-primary py-12 px-4">
            {/* Background Effects */}
            <div className="mesh-background" />

            <div className="container mx-auto max-w-6xl relative z-10">
                {/* Back Button */}
                <div className="mb-6">
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center text-text-secondary hover:text-primary transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to Dashboard
                    </Link>
                </div>

                {/* Header */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center mb-12"
                >
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass mb-4">
                        <Wand2 className="w-5 h-5 text-primary" />
                        <span className="text-sm font-medium">AI-Powered Event Creation</span>
                    </div>
                    <h1 className="text-5xl md:text-6xl font-bold mb-4">
                        <span className="gradient-text">Create Your Event</span>
                    </h1>
                    <p className="text-xl text-text-secondary max-w-2xl mx-auto">
                        Describe your dream event and let AI handle the rest
                    </p>
                </motion.div>

                {/* Mode Toggle */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="flex justify-center mb-8"
                >
                    <div className="inline-flex p-1 rounded-xl glass">
                        <button
                            onClick={() => setCreationMode('ai')}
                            className={`px-6 py-3 rounded-lg flex items-center gap-2 transition-all font-medium ${creationMode === 'ai'
                                ? 'bg-primary text-white shadow-lg shadow-primary/50'
                                : 'text-text-secondary hover:text-white'
                                }`}
                        >
                            <Sparkles className="w-5 h-5" />
                            AI-Powered
                        </button>
                        <button
                            onClick={() => setCreationMode('manual')}
                            className={`px-6 py-3 rounded-lg flex items-center gap-2 transition-all font-medium ${creationMode === 'manual'
                                ? 'bg-primary text-white shadow-lg shadow-primary/50'
                                : 'text-text-secondary hover:text-white'
                                }`}
                        >
                            <Edit3 className="w-5 h-5" />
                            Manual Creation
                        </button>
                    </div>
                </motion.div>

                {/* AI Prompt Input */}
                {creationMode === 'ai' && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                    >

                        <Card variant="glass" className="mb-8">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Sparkles className="w-6 h-6 text-primary" />
                                    Tell us about your event
                                </CardTitle>
                                <CardDescription>
                                    Be as detailed or brief as you like - our AI will fill in the gaps
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    {/* Textarea */}
                                    <div className="relative">
                                        <textarea
                                            value={prompt}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            placeholder="e.g., Tech conference in NYC about AI, Charity marathon for cancer research, Virtual cooking class for Italian cuisine..."
                                            className="w-full h-32 px-4 py-3 bg-bg-secondary/50 border-2 border-white/10 rounded-lg focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all text-white placeholder:text-text-muted resize-none"
                                            disabled={isGenerating}
                                        />
                                        <div className="absolute bottom-3 right-3 text-xs text-text-muted">
                                            {prompt.length}/500
                                        </div>
                                    </div>

                                    {/* Example Prompts */}
                                    <div className="flex flex-wrap gap-2">
                                        <span className="text-sm text-text-secondary">Try:</span>
                                        {examplePrompts.map((example, index) => (
                                            <button
                                                key={index}
                                                onClick={() => setPrompt(example)}
                                                className="text-xs px-3 py-1 rounded-full glass hover:bg-white/10 transition-colors text-text-secondary hover:text-white"
                                                disabled={isGenerating}
                                            >
                                                {example}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Generate Button */}
                                    <Button
                                        variant="gradient"
                                        size="lg"
                                        className="w-full group"
                                        onClick={handleGenerate}
                                        disabled={!prompt.trim() || isGenerating}
                                    >
                                        {isGenerating ? (
                                            <>
                                                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                                AI is working its magic...
                                            </>
                                        ) : (
                                            <>
                                                <Wand2 className="w-5 h-5 mr-2 group-hover:rotate-12 transition-transform" />
                                                Generate with AI
                                            </>
                                        )}
                                    </Button>

                                    {/* Error Message */}
                                    {error && !generatedEvent && (
                                        <div className="flex items-start gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                                            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                                            <div className="flex-1">
                                                <p className="text-sm text-red-400 font-medium">Error</p>
                                                <p className="text-xs text-red-300 mt-1">{error}</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                )}

                {/* Generated Event Preview */}
                {generatedEvent && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="space-y-6"
                    >
                        {/* Cover Images Selection */}
                        <Card variant="glass">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <ImageIcon className="w-6 h-6 text-primary" />
                                        Choose Your Event Cover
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
                                                className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${selectedImageIndex === AI_BANNER
                                                    ? 'border-primary ring-2 ring-primary/50'
                                                    : 'border-white/10 hover:border-white/30'
                                                    }`}
                                            >
                                                <img
                                                    src={`data:image/png;base64,${generatedEvent.aiGeneratedBanner.imageData}`}
                                                    alt="AI Generated Banner"
                                                    className="w-full h-full object-cover"
                                                />
                                                {selectedImageIndex === AI_BANNER && (
                                                    <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                                                        <div className="bg-primary rounded-full p-2">
                                                            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="absolute top-2 left-2">
                                                    <span className="px-2 py-1 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full text-xs font-semibold text-white shadow-lg flex items-center gap-1">
                                                        <Sparkles className="w-3 h-3" />
                                                        AI Generated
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
                                                className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${selectedImageIndex === index
                                                    ? 'border-primary ring-2 ring-primary/50'
                                                    : 'border-white/10 hover:border-white/30'
                                                    }`}
                                            >
                                                <img
                                                    src={image.thumb}
                                                    alt={image.alt}
                                                    className="w-full h-full object-cover"
                                                />
                                                {selectedImageIndex === index && (
                                                    <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                                                        <div className="bg-primary rounded-full p-2">
                                                            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2">
                                                    <p className="text-xs text-white/80">Photo by {image.photographer}</p>
                                                </div>
                                            </button>
                                        ))}
                                        {/* Upload your own */}
                                        <label
                                            htmlFor="ai-image-upload"
                                            className={`relative aspect-video rounded-lg overflow-hidden border-2 border-dashed cursor-pointer transition-all flex items-center justify-center ${selectedImageIndex === UPLOADED_IMAGE
                                                ? 'border-primary ring-2 ring-primary/50'
                                                : 'border-white/20 hover:border-white/40'
                                                }`}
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
                                        <span>Event Details</span>
                                        <span className="text-sm font-normal text-primary">✨ AI Generated</span>
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    {/* Title */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">Event Title</label>
                                        <input
                                            type="text"
                                            name="title"
                                            defaultValue={generatedEvent.title}
                                            required
                                            className="w-full px-4 py-3 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all text-white text-xl font-bold"
                                        />
                                    </div>

                                    {/* Description */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">Description</label>
                                        <textarea
                                            name="description"
                                            defaultValue={generatedEvent.description}
                                            required
                                            className="w-full px-4 py-3 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all text-white h-32 resize-none"
                                        />
                                    </div>

                                    {/* Categories */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">Categories</label>
                                        <CategoryPicker value={aiCategories} onChange={setAiCategories} />
                                    </div>

                                    {/* Quick Form */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-white/10">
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
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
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
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                                <Calendar className="w-4 h-4" />
                                                Start Date & Time
                                            </label>
                                            <input
                                                type="datetime-local"
                                                name="startTime"
                                                defaultValue={toLocalInputValue(generatedEvent.suggestedDate)}
                                                required
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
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
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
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
                                                placeholder="0 for free"
                                                defaultValue="0"
                                                step="0.01"
                                                min="0"
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
                                            />
                                        </div>
                                    </div>

                                    {/* Error Message (shown next to the submit button) */}
                                    {error && (
                                        <div className="flex items-start gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-lg" role="alert">
                                            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                                            <p className="text-sm text-red-300">{error}</p>
                                        </div>
                                    )}

                                    {/* Action Buttons */}
                                    <div className="flex gap-3 pt-4">
                                        <Button
                                            type="button"
                                            variant="gradient"
                                            size="lg"
                                            className="flex-1"
                                            onClick={handleCreateEvent}
                                            disabled={isCreating}
                                        >
                                            {isCreating ? (
                                                <>
                                                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                                    Creating Event...
                                                </>
                                            ) : (
                                                'Create Event'
                                            )}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="lg"
                                            onClick={() => setGeneratedEvent(null)}
                                            disabled={isCreating}
                                        >
                                            Start Over
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </form>
                    </motion.div>
                )}

                {/* Manual Creation Form */}
                {creationMode === 'manual' && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                    >
                        <Card variant="glass">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Edit3 className="w-6 h-6 text-primary" />
                                    Create Event Manually
                                </CardTitle>
                                <CardDescription>
                                    Fill in all the details for your event
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleManualEventCreate} className="space-y-6">
                                    {/* Event Title */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">
                                            Event Title *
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
                                            placeholder="e.g., Tech Conference 2024"
                                            className={`w-full px-4 py-3 bg-bg-secondary/50 border rounded-lg focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all text-white ${validationErrors.title ? 'border-red-500' : 'border-white/10'
                                                }`}
                                        />
                                        {validationErrors.title && (
                                            <p className="text-red-400 text-sm mt-1">{validationErrors.title}</p>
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
                                            placeholder="Describe your event..."
                                            rows={4}
                                            className="w-full px-4 py-3 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all text-white resize-none"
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
                                                placeholder="San Francisco"
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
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
                                                placeholder="USA"
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
                                            />
                                        </div>
                                    </div>

                                    {/* Location Type */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block">
                                            Location Type *
                                        </label>
                                        <div className="flex gap-3">
                                            {(['physical', 'virtual', 'hybrid'] as const).map((type) => (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    onClick={() => setManualFormData({ ...manualFormData, locationType: type })}
                                                    className={`px-4 py-2 rounded-lg capitalize transition-all ${manualFormData.locationType === type
                                                        ? 'bg-primary text-white'
                                                        : 'glass text-text-secondary hover:text-white'
                                                        }`}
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
                                                Start Date & Time *
                                            </label>
                                            <input
                                                type="datetime-local"
                                                required
                                                value={manualFormData.startTime}
                                                onChange={(e) => setManualFormData({ ...manualFormData, startTime: e.target.value })}
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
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
                                                className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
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
                                            placeholder="0 for free"
                                            min="0"
                                            step="0.01"
                                            className="w-full px-4 py-2 bg-bg-secondary/50 border border-white/10 rounded-lg focus:outline-none focus:border-primary/50 text-white"
                                        />
                                    </div>

                                    {/* Image Upload */}
                                    <div>
                                        <label className="text-sm font-medium text-text-secondary mb-2 block flex items-center gap-2">
                                            <Upload className="w-4 h-4" />
                                            Event Banner *
                                        </label>
                                        <div className={`border-2 border-dashed rounded-lg p-8 text-center hover:border-primary/50 transition-all cursor-pointer ${validationErrors.uploadedImage ? 'border-red-500' : 'border-white/20'
                                            }`}>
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
                                            <p className="text-red-400 text-sm mt-1">{validationErrors.uploadedImage}</p>
                                        )}
                                    </div>

                                    {/* Error Message */}
                                    {error && (
                                        <div className="flex items-start gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                                            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                                            <div className="flex-1">
                                                <p className="text-sm text-red-400 font-medium">Error</p>
                                                <p className="text-xs text-red-300 mt-1">{error}</p>
                                            </div>
                                        </div>
                                    )}

                                    {/* Submit Button */}
                                    <div className="flex gap-3 pt-4">
                                        <Button
                                            type="submit"
                                            variant="gradient"
                                            size="lg"
                                            className="flex-1"
                                            disabled={isCreating}
                                        >
                                            {isCreating ? (
                                                <>
                                                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                                    Creating Event...
                                                </>
                                            ) : (
                                                'Create Event'
                                            )}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    </motion.div>
                )}
            </div>
        </div>
    );
}
