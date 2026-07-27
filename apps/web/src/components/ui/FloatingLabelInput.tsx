'use client';

import React, { useState, useEffect, useRef } from 'react';

interface FloatingLabelInputProps {
    label: string;
    type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'tel';
    value: string | number;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onBlur?: () => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    step?: string;
    min?: string;
    max?: string;
    className?: string;
    error?: string;
}

export const FloatingLabelInput: React.FC<FloatingLabelInputProps> = ({
    label,
    type = 'text',
    value,
    onChange,
    onBlur,
    required = false,
    disabled = false,
    placeholder = '',
    step,
    min,
    max,
    className = '',
    error,
}) => {
    const [isFocused, setIsFocused] = useState(false);
    const hasValue = value !== '' && value !== null && value !== undefined;
    const isLabelFloating = type === 'date' || isFocused || hasValue;

    return (
        <div className={`relative ${className}`}>
            <input
                type={type}
                value={value ?? ''}
                onChange={onChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => { setIsFocused(false); onBlur?.(); }}
                disabled={disabled}
                required={required}
                step={step}
                min={min}
                max={max}
                placeholder={isLabelFloating ? placeholder : ''}
                className={`
  w-full h-12 px-4 border-2 rounded-md
  focus:outline-none
  transition-all duration-200
  text-gray-900
  ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}
  ${error ? 'border-red-500' : (isFocused ? 'border-[#0066ff]' : 'border-gray-300')}
`}
            />
            <label
                className={`
          absolute left-3 transition-all duration-200 pointer-events-none
          ${isLabelFloating
                        ? '-top-2.5 text-xs px-1 bg-white'
                        : 'top-1/2 -translate-y-1/2 text-base'
                    }
          ${error ? 'text-red-500' : (isFocused ? 'text-[#0066ff]' : 'text-gray-600')}
        `}
            >
                {label}
                {required && <span className="text-red-500 ml-0.5">*</span>}
            </label>
            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
        </div>
    );
};

interface FloatingLabelSelectProps {
    label: string;
    value: string;
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
    required?: boolean;
    disabled?: boolean;
    children: React.ReactNode;
    className?: string;
    alwaysFloat?: boolean;
    error?: string;
    // Filtro compacto (padrão TradeActive/TradeSpot: "Status", "Setor" etc.) —
    // caixa estreita que se ajusta ao conteúdo em vez de esticar w-full, e um
    // pouco mais baixa. Usar só em barras de filtro, não em formulários.
    compact?: boolean;
}

export const FloatingLabelSelect: React.FC<FloatingLabelSelectProps> = ({
    label,
    value,
    onChange,
    required = false,
    disabled = false,
    children,
    className = '',
    alwaysFloat = false,
    error,
    compact = false,
}) => {
    const [isFocused, setIsFocused] = useState(false);
    const hasValue = value !== '' && value !== null && value !== undefined;
    const isLabelFloating = alwaysFloat || isFocused || hasValue;

    return (
        <div className={`relative ${compact ? 'inline-block' : ''} ${className}`}>
            <select
                value={value}
                onChange={onChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                disabled={disabled}
                required={required}
                className={`
          border-2 rounded-md
          focus:outline-none
          transition-all duration-200
          appearance-none
          text-gray-900
          ${compact ? 'h-10 pl-3 pr-8 text-sm w-auto' : 'h-12 px-4 pr-10 text-base w-full'}
          ${isLabelFloating ? '' : 'text-transparent'}
          ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white cursor-pointer'}
          ${error ? 'border-red-500' : (isFocused ? 'border-[#0066ff]' : 'border-gray-300')}
        `}
            >
                {children}
            </select>

            {/* Label sempre "pousa" em cima da borda (padrão TradeActive/TradeSpot —
                legenda fixa recortando a borda), nunca solta dentro da caixa por
                cima do valor selecionado como fazia antes. */}
            <label className={`
                absolute left-3 px-1 bg-white pointer-events-none transition-all duration-200
                ${isLabelFloating
                    ? '-top-2.5 text-xs'
                    : `top-1/2 -translate-y-1/2 left-4 px-0 ${compact ? 'text-sm' : 'text-base'}`
                }
                ${error ? 'text-red-500' : (isFocused ? 'text-[#0066ff]' : 'text-gray-500')}
            `}>
                {label}{required && <span className="text-red-500 ml-0.5">*</span>}
            </label>

            <div className={`absolute ${compact ? 'right-2' : 'right-3'} top-1/2 -translate-y-1/2 pointer-events-none`}>
                <svg className={compact ? 'w-3.5 h-3.5 text-gray-600' : 'w-4 h-4 text-gray-600'} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
            </div>
            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
        </div>
    );
};

interface FloatingLabelTextareaProps {
    label: string;
    value: string;
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    rows?: number;
    className?: string;
}

export const FloatingLabelTextarea: React.FC<FloatingLabelTextareaProps> = ({
    label,
    value,
    onChange,
    required = false,
    disabled = false,
    placeholder = '',
    rows = 3,
    className = '',
}) => {
    const [isFocused, setIsFocused] = useState(false);
    const hasValue = value !== '';
    const isLabelFloating = isFocused || hasValue;

    return (
        <div className={`relative ${className}`}>
            <textarea
                value={value}
                onChange={onChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                disabled={disabled}
                required={required}
                rows={rows}
                placeholder={isLabelFloating ? placeholder : ''}
                className={`
          w-full px-4 py-3 border-2 rounded-md
          focus:outline-none
          transition-all duration-200
          resize-none
          ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}
          ${isFocused ? 'border-[#0066ff]' : 'border-gray-300'}
        `}
            />
            <label
                className={`
          absolute left-3 transition-all duration-200 pointer-events-none
          ${isLabelFloating
                        ? '-top-2.5 text-xs px-1 bg-white'
                        : 'top-3 text-base'
                    }
          ${isFocused ? 'text-[#0066ff]' : 'text-gray-600'}
        `}
            >
                {label}
                {required && <span className="text-red-500 ml-0.5">*</span>}
            </label>
        </div>
    );
};

interface FloatingLabelComboboxProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: string[];
    priorityOptions?: string[];
    required?: boolean;
    disabled?: boolean;
    className?: string;
    error?: string;
}

export const FloatingLabelCombobox: React.FC<FloatingLabelComboboxProps> = ({
    label,
    value,
    onChange,
    options,
    priorityOptions = [],
    required = false,
    disabled = false,
    className = '',
    error,
}) => {
    const [inputValue, setInputValue] = useState(value);
    const [isOpen, setIsOpen] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => { setInputValue(value); }, [value]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
                setIsFocused(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const isSearching = inputValue.trim() !== '';
    const filteredPriority = priorityOptions.filter(opt =>
        opt.toLowerCase().includes(inputValue.toLowerCase())
    );
    const filteredRest = options
        .filter(opt => !priorityOptions.includes(opt))
        .filter(opt => opt.toLowerCase().includes(inputValue.toLowerCase()));
    const filtered = isSearching ? [...filteredPriority, ...filteredRest] : [...priorityOptions, ...options.filter(opt => !priorityOptions.includes(opt))];
    const isLabelFloating = isFocused || !!inputValue;

    const handleSelect = (option: string) => {
        setInputValue(option);
        onChange(option);
        setIsOpen(false);
        setIsFocused(false);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputValue(e.target.value);
        onChange(e.target.value);
        setIsOpen(true);
    };

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <input
                type="text"
                value={inputValue}
                onChange={handleInputChange}
                onFocus={() => { setIsFocused(true); setIsOpen(true); }}
                disabled={disabled}
                required={required}
                autoComplete="off"
                className={`
                    w-full h-12 px-4 pr-10 border-2 rounded-md
                    focus:outline-none transition-all duration-200
                    text-gray-900 text-sm
                    ${isLabelFloating ? 'pt-4' : 'pt-0'}
                    ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}
                    ${error ? 'border-red-500' : (isFocused ? 'border-[#0066ff]' : 'border-gray-300')}
                `}
            />

            <label className={`
                absolute left-4 pointer-events-none transition-all duration-200
                ${isLabelFloating
                    ? '-top-2.5 text-xs px-1 bg-white text-gray-400'
                    : 'top-1/2 -translate-y-1/2 text-base text-gray-600'
                }
                ${isFocused ? '!text-[#0066ff]' : ''}
            `}>
                {label}{required && <span className="text-red-500 ml-0.5">*</span>}
            </label>

            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
            </div>

            {isOpen && filtered.length > 0 && (
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-md shadow-lg mt-1 max-h-52 overflow-y-auto scrollbar-hide">
                    {!isSearching && priorityOptions.length > 0 && (
                        <>
                            <p className="px-4 pt-2 pb-1 text-[10px] text-[#808080] font-normal uppercase tracking-wide">Sugeridos</p>
                            {filteredPriority.map(option => (
                                <button
                                    key={`priority-${option}`}
                                    type="button"
                                    onMouseDown={(e) => { e.preventDefault(); handleSelect(option); }}
                                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-blue-50 hover:text-[#0066ff] ${option === value ? 'bg-blue-50 text-[#0066ff] font-medium' : 'text-gray-900'}`}
                                >
                                    {option}
                                </button>
                            ))}
                            <div className="border-t border-gray-100 mt-1 mb-1" />
                            <p className="px-4 pt-1 pb-1 text-[10px] text-[#808080] font-normal uppercase tracking-wide">Todos</p>
                        </>
                    )}
                    {(isSearching ? filtered : filteredRest).map(option => (
                        <button
                            key={option}
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); handleSelect(option); }}
                            className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-blue-50 hover:text-[#0066ff] ${option === value ? 'bg-blue-50 text-[#0066ff] font-medium' : 'text-gray-900'}`}
                        >
                            {option}
                        </button>
                    ))}
                </div>
            )}
            {isOpen && isSearching && filtered.length === 0 && (
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-md shadow-lg mt-1">
                    <p className="px-4 py-3 text-sm text-gray-500">Nenhum resultado encontrado</p>
                </div>
            )}

            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
        </div>
    );
};