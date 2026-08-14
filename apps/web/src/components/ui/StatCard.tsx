import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
    label: string;
    value: string | number;
    icon?: LucideIcon;
    trend?: {
        value: string;
        isPositive: boolean;
    };
    description?: string;
    variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
    className?: string;
}

export function StatCard({
    label,
    value,
    icon: Icon,
    trend,
    description,
    variant = 'default',
    className = '',
}: StatCardProps) {
    const iconBgClasses = {
        default: 'bg-light-200 text-text-secondary',
        primary: 'bg-brand/10 text-brand',
        success: 'bg-status-green/10 text-status-green',
        warning: 'bg-status-orange/10 text-status-orange',
        danger: 'bg-status-red/10 text-status-red',
    };

    return (
        <div
            className={`
        bg-white rounded-sm border-2 border-light-400
        p-6
        ${className}
      `.trim().replace(/\s+/g, ' ')}
        >
            <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                    <p className="text-text-secondary text-label uppercase tracking-wide mb-1">{label}</p>
                    <p className="text-text-primary text-title-lg">{value}</p>
                </div>
                {Icon && (
                    <div className={`p-3 rounded-sm ${iconBgClasses[variant]}`}>
                        <Icon className="w-6 h-6" />
                    </div>
                )}
            </div>

            {(trend || description) && (
                <div className="flex items-center gap-2 text-body-md">
                    {trend && (
                        <span className={trend.isPositive ? 'text-status-green' : 'text-status-red'}>
                            {trend.isPositive ? '↑' : '↓'} {trend.value}
                        </span>
                    )}
                    {description && (
                        <span className="text-text-secondary">{description}</span>
                    )}
                </div>
            )}
        </div>
    );
}