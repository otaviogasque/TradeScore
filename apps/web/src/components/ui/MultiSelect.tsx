'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, X } from 'lucide-react';

interface MultiSelectProps {
    label: string;
    options: string[];
    selectedValues: string[];
    onChange: (values: string[]) => void;
    placeholder?: string;
}

export function MultiSelect({ label, options, selectedValues, onChange, placeholder }: MultiSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setIsFocused(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleOption = (option: string) => {
        if (selectedValues.includes(option)) {
            onChange(selectedValues.filter(v => v !== option));
        } else {
            onChange([...selectedValues, option]);
        }
    };

    const removeValue = (value: string, e: React.MouseEvent) => {
        e.stopPropagation();
        onChange(selectedValues.filter(v => v !== value));
    };

    const hasValue = selectedValues.length > 0;
    const isLabelFloating = isFocused || hasValue || isOpen;

    return (
        <div className="relative" ref={dropdownRef}>
            <div
                onClick={() => {
                    setIsOpen(!isOpen);
                    setIsFocused(true);
                }}
                className={`
          relative w-full h-12 px-4 border-2 rounded-md bg-white cursor-pointer
          flex items-center justify-between gap-2
          transition-all duration-200
          ${isOpen || isFocused ? 'border-[#0066ff]' : 'border-gray-300'}
        `}
            >
                <div className="flex flex-wrap gap-1 flex-1 overflow-hidden">
                    {selectedValues.length === 0 ? (
                        <span className="text-transparent">{placeholder || 'Selecione...'}</span>
                    ) : selectedValues.length === 1 ? (
                        <span className="text-gray-900 truncate">{selectedValues[0]}</span>
                    ) : (
                        <span className="text-gray-900">
                            {selectedValues.length} selecionado(s)
                        </span>
                    )}
                </div>
                <ChevronDown className={`w-4 h-4 text-gray-600 transition-transform flex-shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
            </div>

            <label
                className={`
          absolute left-3 transition-all duration-200 pointer-events-none
          ${isLabelFloating
                        ? '-top-2.5 text-xs px-1 bg-white'
                        : 'top-1/2 -translate-y-1/2 text-base'
                    }
          ${isOpen || isFocused ? 'text-[#0066ff]' : 'text-gray-600'}
        `}
            >
                {label}
            </label>

            {isOpen && (
                <div className="absolute z-10 mt-1 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    {options.map(option => (
                        <div
                            key={option}
                            onClick={() => toggleOption(option)}
                            className={`px-3 py-2 cursor-pointer hover:bg-gray-50 flex items-center gap-2 ${selectedValues.includes(option) ? 'bg-blue-50' : ''
                                }`}
                        >
                            <input
                                type="checkbox"
                                checked={selectedValues.includes(option)}
                                onChange={() => { }}
                                className="w-4 h-4 text-[#0066ff] bg-white border-gray-300 rounded focus:ring-[#0066ff] accent-[#0066ff]"
                            />
                            <span className="text-gray-900">{option}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}