'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Check } from 'lucide-react';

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
  w-full h-12 px-4 border-2 rounded-lg
  focus:outline-none
  transition-all duration-200
  text-gray-900
  ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}
  ${error ? 'border-red-500' : (isFocused ? 'border-[#0066ff]' : 'border-gray-300')}
`}
            />
            {/* z-10: garante que a label fique ACIMA do input no stacking, senão a
                borda do campo passa por cima dela e o efeito de "recorte" quebra
                (ver componente base FloatingInput do TradeActive/TradeSpot). */}
            <label
                className={`
          absolute transition-all duration-200 pointer-events-none z-10
          ${isLabelFloating
                        ? '-top-1 left-5 text-xs px-1 bg-white'
                        : 'top-1/2 -translate-y-1/2 left-3 text-base'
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

interface SelectOption {
    value: string;
    label: React.ReactNode;
    disabled?: boolean;
}

// Lê os filhos <option> (inclusive dentro de arrays de .map() e fragments) e
// vira uma lista própria de opções — permite desenhar o dropdown a dedo (item
// selecionado em negrito + check, como no seletor "Setor" do TradeActive/
// TradeSpot) em vez de depender do <select> nativo do navegador, que não dá
// pra estilizar. Opções "" disabled hidden (truque comum pra placeholder em
// select nativo) são ignoradas — aqui o placeholder já vem do label flutuante.
function extractOptions(children: React.ReactNode): SelectOption[] {
    const options: SelectOption[] = [];
    React.Children.forEach(children, (child) => {
        if (!React.isValidElement(child) || child.type !== 'option') return;
        const props = child.props as { value?: string | number; children?: React.ReactNode; disabled?: boolean };
        if (props.disabled) return;
        options.push({ value: String(props.value ?? ''), label: props.children, disabled: props.disabled });
    });
    return options;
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
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const hasValue = value !== '' && value !== null && value !== undefined;
    const isLabelFloating = alwaysFloat || isFocused || hasValue;

    const options = useMemo(() => extractOptions(children), [children]);
    const selected = options.find((opt) => opt.value === value);

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
                setIsFocused(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const handleSelect = (opt: SelectOption) => {
        onChange({ target: { value: opt.value } } as React.ChangeEvent<HTMLSelectElement>);
        setIsOpen(false);
        setIsFocused(false);
    };

    const handleToggle = () => {
        if (disabled) return;
        setIsFocused(true);
        setIsOpen((o) => !o);
    };

    return (
        <div ref={containerRef} className={`relative ${compact ? 'inline-block' : ''} ${className}`}>
            <button
                type="button"
                onClick={handleToggle}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                className={`
          border-2 rounded-lg text-left
          focus:outline-none
          transition-colors duration-200
          flex items-center
          ${compact ? 'h-10 pl-3 pr-9 text-sm w-auto' : 'h-12 px-4 pr-11 text-base w-full'}
          ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white cursor-pointer'}
          ${error
                        ? 'border-red-500'
                        : isFocused
                            ? 'border-[#0066ff]'
                            : 'border-gray-300 hover:border-gray-400'}
        `}
            >
                <span className={`truncate ${isLabelFloating ? 'text-gray-900' : 'text-transparent'}`}>
                    {selected?.label ?? value}
                </span>
            </button>

            {/* Label "pousa" em cima da borda (padrão TradeActive/TradeSpot — legenda
                fixa recortando a borda). left-5 (não left-3): o retângulo reto da
                label precisa ficar bem longe do canto ARREDONDADO da caixa — perto
                demais do canto, o retângulo de fundo branco da label se sobrepõe à
                curva do border-radius e "quadra" visualmente o canto, quebrando o
                arredondado em vez de só recortar a linha reta da borda. */}
            <label className={`
                absolute left-5 px-1 bg-white pointer-events-none transition-all duration-200 z-10
                ${isLabelFloating
                    ? '-top-1 text-xs'
                    : `top-1/2 -translate-y-1/2 left-4 px-0 ${compact ? 'text-sm' : 'text-base'}`
                }
                ${error ? 'text-red-500' : (isFocused ? 'text-[#0066ff]' : 'text-gray-600')}
            `}>
                {label}{required && <span className="text-red-500 ml-0.5">*</span>}
            </label>

            {/* Chevron acompanha o foco, igual à borda, e vira ao abrir. */}
            <div className={`absolute ${compact ? 'right-2.5' : 'right-3.5'} top-1/2 -translate-y-1/2 pointer-events-none transition-colors duration-200 ${disabled ? 'text-gray-400' : isFocused ? 'text-[#0066ff]' : 'text-gray-500'}`}>
                <svg className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''} ${compact ? 'w-4 h-4' : 'w-[18px] h-[18px]'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
            </div>

            {/* Dropdown próprio: item selecionado em negrito + check, igual ao
                seletor "Setor" de referência — sem depender do <select> nativo. */}
            {isOpen && (
                <div className="absolute z-50 w-full min-w-max bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-60 overflow-y-auto">
                    {options.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => handleSelect(opt)}
                                className={`w-full flex items-center justify-between gap-3 text-left px-4 py-2.5 text-sm transition-colors hover:bg-blue-50 hover:text-[#0066ff] ${isSelected ? 'font-bold text-gray-900' : 'font-normal text-gray-700'}`}
                            >
                                <span className="truncate">{opt.label}</span>
                                {isSelected && <Check className="w-4 h-4 flex-shrink-0" />}
                            </button>
                        );
                    })}
                    {options.length === 0 && (
                        <p className="px-4 py-3 text-sm text-gray-500">Nenhuma opção disponível</p>
                    )}
                </div>
            )}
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
          w-full px-4 py-3 border-2 rounded-lg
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
                    w-full h-12 px-4 pr-10 border-2 rounded-lg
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
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-52 overflow-y-auto scrollbar-hide">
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
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1">
                    <p className="px-4 py-3 text-sm text-gray-500">Nenhum resultado encontrado</p>
                </div>
            )}

            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
        </div>
    );
};