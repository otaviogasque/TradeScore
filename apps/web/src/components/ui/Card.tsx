import { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverable?: boolean;
}

export function Card({ children, className = '', padding = 'md', hoverable = false }: CardProps) {
  const paddingClasses = {
    none: '',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  return (
    <div 
      className={`
        bg-white rounded-lg shadow-sm border border-gray-100
        ${paddingClasses[padding]}
        ${hoverable ? 'hover:shadow-md transition-shadow duration-200' : ''}
        ${className}
      `.trim().replace(/\s+/g, ' ')}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, action, className = '' }: CardHeaderProps) {
  return (
    <div className={`flex items-start justify-between mb-6 ${className}`}>
      <div>
        <h2 className="text-gray-900 text-lg">{title}</h2>
        {subtitle && <p className="text-gray-500 text-sm mt-1">{subtitle}</p>}
      </div>
      {action && <div className="flex-shrink-0 ml-4">{action}</div>}
    </div>
  );
}

interface CardSectionProps {
  children: ReactNode;
  className?: string;
  noDivider?: boolean;
}

export function CardSection({ children, className = '', noDivider = false }: CardSectionProps) {
  return (
    <div className={`${!noDivider ? 'border-t border-gray-100 pt-6 mt-6' : ''} ${className}`}>
      {children}
    </div>
  );
}
