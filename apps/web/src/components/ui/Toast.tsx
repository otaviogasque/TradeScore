'use client';

import { useEffect } from 'react';
import { CheckCircle, XCircle, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastProps {
    id: string;
    type: ToastType;
    title: string;
    message?: string;
    duration?: number;
    onClose: (id: string) => void;
}

export function Toast({ id, type, title, message, duration = 5000, onClose }: ToastProps) {
    useEffect(() => {
        if (duration > 0) {
            const timer = setTimeout(() => {
                onClose(id);
            }, duration);
            return () => clearTimeout(timer);
        }
    }, [id, duration, onClose]);

    const icons = {
        success: CheckCircle,
        error: XCircle,
        warning: AlertCircle,
        info: Info,
    };

    const colors = {
        success: {
            bg: 'bg-green-50',
            border: 'border-green-200',
            icon: 'text-green-600',
            title: 'text-green-900',
            message: 'text-green-700',
        },
        error: {
            bg: 'bg-red-50',
            border: 'border-red-200',
            icon: 'text-red-600',
            title: 'text-red-900',
            message: 'text-red-700',
        },
        warning: {
            bg: 'bg-yellow-50',
            border: 'border-yellow-200',
            icon: 'text-yellow-600',
            title: 'text-yellow-900',
            message: 'text-yellow-700',
        },
        info: {
            bg: 'bg-blue-50',
            border: 'border-blue-200',
            icon: 'text-blue-600',
            title: 'text-blue-900',
            message: 'text-blue-700',
        },
    };

    const Icon = icons[type];
    const colorScheme = colors[type];

    return (
        <div
            className={`
        ${colorScheme.bg} ${colorScheme.border} border rounded-lg shadow-lg p-4 mb-3
        min-w-[320px] max-w-md
        animate-slide-in-right
        hover:shadow-xl transition-shadow
      `}
        >
            <div className="flex items-start gap-3">
                <Icon className={`w-5 h-5 ${colorScheme.icon} flex-shrink-0 mt-0.5`} />

                <div className="flex-1 min-w-0">
                    <h4 className={`${colorScheme.title} mb-1`}>{title}</h4>
                    {message && (
                        <p className={`text-sm ${colorScheme.message} whitespace-pre-line`}>{message}</p>
                    )}
                </div>

                <button
                    onClick={() => onClose(id)}
                    className={`${colorScheme.icon} hover:opacity-70 transition-opacity flex-shrink-0`}
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}