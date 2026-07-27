'use client';

import { ButtonHTMLAttributes, ReactNode } from 'react';
import { LucideIcon, Loader2 } from 'lucide-react';
import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 px-4 py-2.5 text-sm',
    {
        variants: {
            variant: {
                default: 'bg-[#0066ff] text-white hover:bg-[#0052cc] shadow-sm',
                outline: 'border-2 border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
                destructive: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
                ghost: 'text-gray-700 hover:bg-gray-100',
                link: 'text-[#0066ff] hover:underline',
            },
        },
        defaultVariants: {
            variant: 'default',
        },
    },
);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'success' | 'link';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
  iconOnly?: boolean;
  children?: ReactNode;
  fullWidth?: boolean;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconPosition = 'left',
  iconOnly = false,
  children,
  fullWidth = false,
  loading = false,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  // rounded-lg = 8px — radius padrão de botões de ação no design system (ver token "radius-sm").
  const baseClasses = 'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2';
  
  const variantClasses = {
    primary: 'bg-[#0066ff] text-white hover:bg-[#0052cc] shadow-sm hover:shadow focus:ring-[#0066ff]/50 active:scale-[0.98]',
    secondary: 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200 active:scale-[0.98]',
    outline: 'border-2 border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 active:scale-[0.98]',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm hover:shadow focus:ring-red-500/50 active:scale-[0.98]',
    ghost: 'text-gray-700 hover:bg-gray-100 hover:text-gray-900 active:scale-[0.98]',
    success: 'bg-green-600 text-white hover:bg-green-700 shadow-sm hover:shadow focus:ring-green-500/50 active:scale-[0.98]',
    link: 'text-[#0066ff] hover:text-[#0052cc] hover:underline',
  };

  const sizeClasses = {
    xs: iconOnly ? 'p-1.5' : 'px-2.5 py-1.5 text-xs',
    sm: iconOnly ? 'p-2' : 'px-3 py-2 text-sm',
    md: iconOnly ? 'p-2.5' : 'px-4 py-2.5 text-sm',
    lg: iconOnly ? 'p-3' : 'px-6 py-3 text-base',
  };

  const iconSizeClasses = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-5 h-5',
  };

  const classes = `
    ${baseClasses}
    ${sizeClasses[size]}
    ${variantClasses[variant]}
    ${fullWidth ? 'w-full' : ''}
    ${className}
  `.trim().replace(/\s+/g, ' ');

  const iconSize = iconSizeClasses[size];

  return (
    <button 
      className={classes} 
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 className={`${iconSize} animate-spin`} />
          {!iconOnly && children}
        </>
      ) : (
        <>
          {Icon && iconPosition === 'left' && <Icon className={iconSize} />}
          {!iconOnly && children}
          {Icon && iconPosition === 'right' && <Icon className={iconSize} />}
        </>
      )}
    </button>
  );
}
