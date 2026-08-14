'use client';

import React, { useState, useEffect } from 'react';

interface FloatingLabelCurrencyInputProps {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  error?: string;
  /** Teto opcional (ex.: 100000) — dígitos que fariam o valor ultrapassá-lo são bloqueados ao digitar. */
  max?: number;
}

export const FloatingLabelCurrencyInput: React.FC<FloatingLabelCurrencyInputProps> = ({
  label,
  value,
  onChange,
  required = false,
  disabled = false,
  className = '',
  error,
  max,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [inputValue, setInputValue] = useState('');

  // Formata número para exibição quando NÃO está focado (1234.56 -> "R$ 1.234,56")
  const formatToCurrency = (val: string | number): string => {
    if (!val && val !== 0) return '';
    
    const numValue = typeof val === 'string' ? parseFloat(val) : val;
    if (isNaN(numValue)) return '';
    
    return numValue.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  // Quando o value externo muda e o input NÃO está focado, atualiza o inputValue
  useEffect(() => {
    if (!isFocused) {
      if (value) {
        const numValue = parseFloat(value.toString());
        if (!isNaN(numValue)) {
          const [intPart, decPart] = numValue.toFixed(2).split('.');
          const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
          setInputValue(`R$ ${formattedInt},${decPart}`);
        }
      } else {
        setInputValue('');
      }
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    
    // Remove "R$ " e espaços, mantém apenas números e vírgula
    let cleaned = rawValue.replace(/^R\$\s*/, '').replace(/\./g, '').replace(/[^\d,]/g, '');
    
    // Se vazio, limpa tudo
    if (!cleaned) {
      setInputValue('');
      onChange('');
      return;
    }
    
    // Separa inteiro e decimal
    const parts = cleaned.split(',');
    let intPart = parts[0] || '';
    let decPart = parts[1] !== undefined ? parts[1] : '';
    
    // Remove zeros à esquerda
    intPart = intPart.replace(/^0+/, '') || '0';
    
    // Limita a 8 dígitos
    if (intPart.length > 8) {
      return; // Não permite digitar mais
    }
    
    // Limita decimais a 2
    decPart = decPart.slice(0, 2);

    // Envia para o onChange sem formatação (apenas número com ponto decimal)
    const normalized = intPart + (decPart ? '.' + decPart : '');

    // Teto opcional — bloqueia o dígito que faria o valor ultrapassar o máximo,
    // em vez de aceitar e só reclamar depois no submit.
    if (max != null && parseFloat(normalized) > max) {
      return;
    }

    // Formata com pontos de milhar
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

    // Monta o valor formatado
    let formatted = `R$ ${formattedInt}`;
    if (parts.length > 1) {
      formatted += `,${decPart}`;
    }

    setInputValue(formatted);
    onChange(normalized);
  };

  const handleFocus = () => {
    setIsFocused(true);
    
    // Formata o valor atual para edição
    if (value) {
      const numValue = parseFloat(value.toString());
      if (!isNaN(numValue)) {
        const [intPart, decPart] = numValue.toFixed(2).split('.');
        const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        setInputValue(`R$ ${formattedInt},${decPart}`);
      }
    } else {
      setInputValue('');
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    
    // Formata para ter sempre 2 casas decimais
    if (value) {
      const numValue = parseFloat(value.toString());
      if (!isNaN(numValue)) {
        onChange(numValue.toFixed(2));
      }
    }
  };

  const hasValue = value !== '' && value !== null && value !== undefined && value !== '0' && value !== '0.00';
  const isLabelFloating = isFocused || hasValue || inputValue !== '';

  return (
    <div className={`relative ${className}`}>
      <input
        type="text"
        value={inputValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        disabled={disabled}
        required={required}
        placeholder={isFocused ? 'R$ 0,00' : ''}
        className={`
          w-full h-12 px-4 border-2 rounded-sm
          focus:outline-none
          transition-all duration-200
          text-text-primary
          ${disabled ? 'bg-light-200 cursor-not-allowed' : 'bg-white'}
          ${error ? 'border-status-red' : (isFocused ? 'border-[#0066ff]' : 'border-light-400')}
        `}
      />
      <label
        className={`
          absolute left-3 transition-all duration-200 pointer-events-none
          ${isLabelFloating
            ? '-top-2.5 text-caption px-1 bg-white'
            : 'top-1/2 -translate-y-1/2 text-body-lg'
          }
          ${error ? 'text-status-red' : (isFocused ? 'text-brand' : 'text-text-secondary')}
        `}
      >
        {label}
        {required && <span className="text-status-red ml-0.5">*</span>}
      </label>
      {error && <p className="mt-1 text-caption text-status-red">{error}</p>}
    </div>
  );
};
