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
  // rounded-sm = 8px, o raio de TODOS os botões ("10 — Botões": "manter o
  // border-radius: 8px em todos os tipos. Não criar variantes com outros valores").
  const baseClasses = 'inline-flex items-center justify-center gap-2 rounded-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-black/50';

  // Botão tem DOIS estados visuais, e só dois ("10 — Botões"):
  //   Padrão — fundo branco, borda sutil #d9d9d9, texto preto, Regular 13px
  //   Ativo  — fundo preto, texto branco, Bold 13px
  //
  // "Todos os botões são exclusivamente preto/branco. Não usar cores de status em
  // botões." Isso remove o azul de marca do `primary`, o vermelho de `danger` e o
  // verde de `success`: os três são ações de confirmação, então todos viram Ativo.
  // Os nomes das variantes sobrevivem só como semântica de chamada — `danger`
  // continua marcando "isto destrói algo" no código, mas não pinta mais de vermelho.
  const ATIVO = 'bg-black text-white text-body-sm-bold hover:opacity-90 shadow-sm hover:shadow active:scale-[0.98]';
  const PADRAO = 'bg-white text-black text-body-sm border border-light-400 hover:bg-light-200 active:scale-[0.98]';

  const variantClasses = {
    primary: ATIVO,
    danger: ATIVO,
    success: ATIVO,
    secondary: PADRAO,
    outline: PADRAO,
    ghost: PADRAO,
    // `link` não é um contêiner de botão — é texto clicável. Fica preto porque a
    // regra veta cor, e o sublinhado passa a ser a única afordância.
    link: 'text-black text-body-sm underline-offset-2 hover:underline',
  };

  // Altura 45px do Tipo 1. A largura fixa de 316px do spec NÃO está aqui: ela vale
  // para o painel de ações vertical, e aplicá-la a botão de tabela ou rodapé de
  // modal quebraria os dois.
  //
  // `sm` é menor que o único tamanho do spec e existe para ações inline em tabela.
  // O token set "10 — Botões" anuncia "três tipos identificados" mas só documenta o
  // Tipo 1 (ação com texto) e o Tipo 2 (ícone de filtro) — o Tipo 3, que muito
  // provavelmente é este botão compacto, nunca chegou. Decidido em 14/08/2026 manter
  // `sm` como desvio consciente até o Tipo 3 ser especificado.
  const sizeClasses = {
    xs: iconOnly ? 'p-1.5' : 'px-2.5 py-1.5',
    sm: iconOnly ? 'p-2' : 'h-9 px-3',
    md: iconOnly ? 'p-2.5' : 'h-[45px] px-4',
    lg: iconOnly ? 'p-3' : 'h-[45px] px-6',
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
