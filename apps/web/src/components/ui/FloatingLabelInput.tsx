'use client';

import React, { useState } from 'react';

interface FloatingLabelInputProps {
    label: string;
    type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'tel';
    value: string | number;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    step?: string;
    min?: string;
    className?: string;
    error?: string;
}

export const FloatingLabelInput: React.FC<FloatingLabelInputProps> = ({
    label,
    type = 'text',
    value,
    onChange,
    required = false,
    disabled = false,
    placeholder = '',
    step,
    min,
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
                value={value}
                onChange={onChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                disabled={disabled}
                required={required}
                step={step}
                min={min}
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
}) => {
    const [isFocused, setIsFocused] = useState(false);
    const hasValue = value !== '' && value !== null && value !== undefined;
    const isLabelFloating = alwaysFloat || isFocused || hasValue;

    return (
        <div className={`relative ${className}`}>
            <select
                value={value}
                onChange={onChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                disabled={disabled}
                required={required}
                className={`
          w-full h-12 px-4 pr-10 border-2 rounded-md
          focus:outline-none
          transition-all duration-200
          appearance-none
          text-gray-900
          ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white cursor-pointer'}
          ${error ? 'border-red-500' : (isFocused ? 'border-[#0066ff]' : 'border-gray-300')}
          ${alwaysFloat ? 'pt-2' : ''}
        `}
            >
                {children}
            </select>

            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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