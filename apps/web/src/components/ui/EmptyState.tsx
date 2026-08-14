import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface EmptyStateProps {
    icon: LucideIcon;
    title: string;
    description?: string;
    action?: {
        label: string;
        onClick: () => void;
        icon?: LucideIcon;
    };
    className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className = '' }: EmptyStateProps) {
    return (
        <div className={`flex flex-col items-center justify-center py-12 px-4 text-center ${className}`}>
            <div className="w-16 h-16 rounded-full bg-light-200 flex items-center justify-center mb-4">
                <Icon className="w-8 h-8 text-text-secondary" />
            </div>
            <h3 className="text-text-primary text-title-md mb-2">{title}</h3>
            {description && <p className="text-text-secondary text-body-md mb-6 max-w-md">{description}</p>}
            {action && (
                <Button
                    variant="primary"
                    icon={action.icon}
                    onClick={action.onClick}
                >
                    {action.label}
                </Button>
            )}
        </div>
    );
}