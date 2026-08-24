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

  /**
   * Acumulador de CENTAVOS.
   *
   * O modelo anterior era "digite a vírgula": você escrevia `1234,56` e os centavos
   * só existiam depois de teclar a vírgula. Agora os dígitos entram sempre pela
   * direita e o número se monta ao vivo:
   *
   *   1      -> R$ 0,01
   *   12     -> R$ 0,12
   *   123    -> R$ 1,23
   *   12345  -> R$ 123,45
   *
   * Backspace remove o último dígito e o número desmonta na mesma lógica. Nada de
   * separador digitável: vírgula e ponto são ignorados, o que também elimina o
   * ambíguo "1.234" (mil e duzentos ou um vírgula dois?).
   */
  const centsFromValue = (val: string | number): string => {
    if (val === '' || val === null || val === undefined) return '';
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (isNaN(num) || num === 0) return '';
    return String(Math.round(num * 100));
  };

  const [digits, setDigits] = useState<string>(() => centsFromValue(value));

  // Ressincroniza quando o valor externo muda (ex.: limpar filtros, abrir modal em
  // modo edição) — mas nunca enquanto o campo está focado, para não brigar com quem
  // está digitando.
  useEffect(() => {
    if (!isFocused) setDigits(centsFromValue(value));
  }, [value, isFocused]);

  const formatDigits = (d: string): string => {
    if (!d) return '';
    const padded = d.padStart(3, '0');
    const cents = padded.slice(-2);
    const int = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
    const withThousands = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `R$ ${withThousands},${cents}`;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Só os dígitos importam: qualquer outro caractere é descartado, então colar
    // "R$ 1.234,56" funciona igual a digitar 123456.
    let next = e.target.value.replace(/\D/g, '').replace(/^0+/, '');

    if (!next) {
      setDigits('');
      onChange('');
      return;
    }

    const numeric = parseInt(next, 10) / 100;

    // Teto — bloqueia o dígito que faria passar do máximo, em vez de aceitar e só
    // reclamar no submit.
    if (max != null && numeric > max) return;

    setDigits(next);
    onChange(numeric.toFixed(2));
  };

  const handleFocus = () => setIsFocused(true);

  const handleBlur = () => {
    setIsFocused(false);
    // Sem normalização extra: o valor emitido já sai sempre com 2 casas do handleChange.
  };

  const inputValue = formatDigits(digits);
  const isLabelFloating = isFocused || inputValue !== '';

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
