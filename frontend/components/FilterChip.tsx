import { X } from 'lucide-react';

interface FilterChipProps {
    label: string;
    onRemove: () => void;
}

export function FilterChip({ label, onRemove }: FilterChipProps) {
    return (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-primary/20 text-primary rounded-full text-sm border border-primary/30 hover:bg-primary/30 transition-colors">
            <span className="font-medium">{label}</span>
            <button
                onClick={onRemove}
                className="hover:bg-white/10 rounded-full p-0.5 transition-colors"
                aria-label={`Remove ${label} filter`}
            >
                <X className="w-3.5 h-3.5" />
            </button>
        </div>
    );
}
