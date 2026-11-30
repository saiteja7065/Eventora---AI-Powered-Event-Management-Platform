import { X } from 'lucide-react';

interface FilterChipProps {
    label: string;
    onRemove: () => void;
}

export function FilterChip({ label, onRemove }: FilterChipProps) {
    return (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-mist text-primary rounded-full text-sm border border-line hover:bg-mist transition-colors">
            <span className="font-medium">{label}</span>
            <button
                onClick={onRemove}
                className="hover:bg-mist rounded-full p-0.5 transition-colors"
                aria-label={`Remove ${label} filter`}
            >
                <X className="w-3.5 h-3.5" />
            </button>
        </div>
    );
}
