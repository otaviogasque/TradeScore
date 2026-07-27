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
        default: 'bg-gray-100 text-gray-600',
        primary: 'bg-blue-50 text-[#0066ff]',
        success: 'bg-green-50 text-green-600',
        warning: 'bg-yellow-50 text-yellow-600',
        danger: 'bg-red-50 text-red-600',
    };

    return (
        <div
            className={`
        bg-white rounded-lg border-2 border-gray-300
        p-6
        ${className}
      `.trim().replace(/\s+/g, ' ')}
        >
            <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                    <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">{label}</p>
                    <p className="text-gray-900 text-2xl">{value}</p>
                </div>
                {Icon && (
                    <div className={`p-3 rounded-lg ${iconBgClasses[variant]}`}>
                        <Icon className="w-6 h-6" />
                    </div>
                )}
            </div>

            {(trend || description) && (
                <div className="flex items-center gap-2 text-sm">
                    {trend && (
                        <span className={trend.isPositive ? 'text-green-600' : 'text-red-600'}>
                            {trend.isPositive ? '↑' : '↓'} {trend.value}
                        </span>
                    )}
                    {description && (
                        <span className="text-gray-500">{description}</span>
                    )}
                </div>
            )}
        </div>
    );
}