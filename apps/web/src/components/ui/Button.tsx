'use client';

import { ButtonHTMLAttributes, ReactNode } from 'react';
import { LucideIcon, Loader2 } from 'lucide-react';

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
  // rounded-lg = 12px, o degrau de card/modal/botão do design system (token "03 — Raio de Borda").
  // O comentário anterior afirmava "rounded-lg = 8px ... ver token radius-sm" — errado nas três
  // pontas: rounded-lg valia 10px, radius-sm vale 4px, e 8px é radius-md.
  const baseClasses = 'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2';
  
  // `danger` e `success` usavam red-600/green-600 do Tailwind, fora da paleta da empresa.
  // Agora usam as variantes -on-light: mesma matiz de #ff0000/#00e676, escurecida até
  // suportar texto branco. As cores puras não servem de preenchimento — #00e676 com
  // branco dá 1.50:1. O green-600 anterior também reprovava (3.30:1); red-600 passava
  // por acidente, não por estar na paleta.
  const variantClasses = {
    primary: 'bg-[#0066ff] text-white hover:bg-[#0052cc] shadow-sm hover:shadow focus:ring-[#0066ff]/50 active:scale-[0.98]',
    secondary: 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-200 active:scale-[0.98]',
    outline: 'border-2 border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-400 active:scale-[0.98]',
    danger: 'bg-status-danger-on-light text-white hover:bg-[#c30000] shadow-sm hover:shadow focus:ring-status-danger/50 active:scale-[0.98]',
    ghost: 'text-gray-700 hover:bg-gray-100 hover:text-gray-900 active:scale-[0.98]',
    success: 'bg-status-success-on-light text-white hover:bg-[#007039] shadow-sm hover:shadow focus:ring-status-success/50 active:scale-[0.98]',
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
