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
    const variantClasses = {
        default: 'border-l-gray-300',
        primary: 'border-l-[#0066ff]',
        success: 'border-l-green-500',
        warning: 'border-l-yellow-500',
        danger: 'border-l-red-500',
    };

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
        bg-white rounded-lg shadow-sm border border-gray-100 border-l-4
        ${variantClasses[variant]}
        p-6 hover:shadow-md transition-shadow duration-200
        ${className}
      `.trim().replace(/\s+/g, ' ')}
        >
            <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                    <p className="text-gray-600 text-sm mb-1">{label}</p>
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