'use client';

import { Check } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';

interface CategoryPickerProps {
    value: string[];
    onChange: (categories: string[]) => void;
    max?: number;
    error?: string;
}

/** Toggleable chips for choosing event categories from the shared list. */
export default function CategoryPicker({ value, onChange, max = 5, error }: CategoryPickerProps) {
    const toggle = (id: string) => {
        if (value.includes(id)) {
            onChange(value.filter((c) => c !== id));
        } else if (value.length < max) {
            onChange([...value, id]);
        }
    };

    return (
        <div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Event categories">
                {CATEGORIES.map((category) => {
                    const selected = value.includes(category.id);
                    const disabled = !selected && value.length >= max;
                    return (
                        <button
                            key={category.id}
                            type="button"
                            onClick={() => toggle(category.id)}
                            disabled={disabled}
                            aria-pressed={selected}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition-all ${selected
                                ? 'bg-primary/20 border-primary text-white'
                                : 'glass border-white/10 text-text-secondary hover:text-white hover:border-white/30'
                                } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                            {selected && <Check className="w-3.5 h-3.5" />}
                            {category.label}
                        </button>
                    );
                })}
            </div>
            <p className="text-xs text-text-muted mt-2">
                {value.length}/{max} selected
            </p>
            {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
        </div>
    );
}
