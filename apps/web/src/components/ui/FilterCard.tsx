import { ReactNode } from 'react';

interface FilterCardProps {
    children: ReactNode;
}

export function FilterCard({ children }: FilterCardProps) {
    return (
        <div className="bg-white rounded-lg shadow mb-6">
            {children}
        </div>
    );
}

interface FilterSectionProps {
    title: string;
    children: ReactNode;
    action?: ReactNode;
    className?: string;
}

export function FilterSection({ title, children, action, className = '' }: FilterSectionProps) {
    return (
        <div className={`p-6 ${className}`}>
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-gray-900">{title}</h3>
                {action && <div>{action}</div>}
            </div>
            {children}
        </div>
    );
}

interface FilterGridProps {
    children: ReactNode;
    columns?: 2 | 3 | 4;
    className?: string;
}

export function FilterGrid({ children, columns = 4, className = '' }: FilterGridProps) {
    const gridCols = {
        2: 'grid-cols-2',
        3: 'grid-cols-3',
        4: 'grid-cols-4',
    };

    return (
        <div className={`grid ${gridCols[columns]} gap-4 ${className}`}>
            {children}
        </div>
    );
}