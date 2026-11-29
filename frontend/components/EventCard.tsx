import Link from 'next/link';
import Image from 'next/image';
import { getCategoryColor, getCategoryLabel } from '@/lib/categories';
import { motion } from 'framer-motion';
import { MapPin, Calendar, IndianRupee, Users } from 'lucide-react';
import { Card } from './ui/card';

interface EventCardProps {
    event: {
        id: string;
        title: string;
        description: string;
        coverImage: {
            url: string;
            alt: string;
        };
        categories: string[];
        city: string;
        country: string;
        startTime: string | Date;
        ticketPrice: number;
        capacity?: number;
        locationType: string;
    };
}

export default function EventCard({ event }: EventCardProps) {
    // Format date
    const eventDate = new Date(event.startTime);
    const formattedDate = eventDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });
    const formattedTime = eventDate.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    });

    // Format price
    const priceDisplay = event.ticketPrice === 0 ? 'FREE' : `₹${event.ticketPrice.toFixed(2)}`;


    return (
        <Link href={`/events/${event.id}`}>
            <motion.div
                whileHover={{ scale: 1.02, y: -5 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2 }}
            >
                <Card variant="glass" className="overflow-hidden cursor-pointer h-full group">
                    {/* Event Image */}
                    <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-primary/20 to-purple-600/20">
                        <Image
                            src={event.coverImage.url}
                            alt={event.coverImage.alt || event.title}
                            fill
                            className="object-cover transition-transform duration-300 group-hover:scale-110"
                            unoptimized
                            loading="eager"
                            onError={(e) => {
                                // Hide broken image, show gradient background
                                e.currentTarget.style.display = 'none';
                            }}
                        />

                        {/* Gradient Overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                        {/* Category Badges */}
                        <div className="absolute top-4 right-4 flex gap-2">
                            {event.categories.slice(0, 2).map((category) => {
                                const gradient = getCategoryColor(category);
                                return (
                                    <div
                                        key={category}
                                        className={`px-2 py-1 rounded-md text-xs font-medium text-white bg-gradient-to-r ${gradient} backdrop-blur-sm`}
                                    >
                                        {getCategoryLabel(category)}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Event Details */}
                    <div className="p-4">
                        {/* Title */}
                        <h3 className="text-lg font-bold mb-2 line-clamp-2 group-hover:text-primary transition-colors">
                            {event.title}
                        </h3>

                        {/* Description */}
                        <p className="text-sm text-text-secondary mb-4 line-clamp-2">
                            {event.description}
                        </p>

                        {/* Info Grid */}
                        <div className="space-y-2">
                            {/* Location */}
                            <div className="flex items-center gap-2 text-sm text-text-secondary">
                                <MapPin className="w-4 h-4 text-primary flex-shrink-0" />
                                <span className="truncate">
                                    {event.city}, {event.country}
                                    {event.locationType === 'virtual' && ' (Virtual)'}
                                    {event.locationType === 'hybrid' && ' (Hybrid)'}
                                </span>
                            </div>

                            {/* Date & Time */}
                            <div className="flex items-center gap-2 text-sm text-text-secondary">
                                <Calendar className="w-4 h-4 text-primary flex-shrink-0" />
                                <span>
                                    {formattedDate} · {formattedTime}
                                </span>
                            </div>

                            {/* Capacity */}
                            {event.capacity && (
                                <div className="flex items-center gap-2 text-sm text-text-secondary">
                                    <Users className="w-4 h-4 text-primary flex-shrink-0" />
                                    <span>
                                        Up to {event.capacity} attendees
                                    </span>
                                </div>
                            )}

                            {/* Price */}
                            <div className="flex items-center gap-2 text-sm">
                                <IndianRupee className="w-4 h-4 text-primary flex-shrink-0" />
                                <span className={`font-semibold ${event.ticketPrice === 0
                                    ? 'text-green-500'
                                    : 'text-primary'
                                    }`}>
                                    {priceDisplay}
                                </span>
                            </div>
                        </div>
                    </div>
                </Card>
            </motion.div>
        </Link>
    );
}
