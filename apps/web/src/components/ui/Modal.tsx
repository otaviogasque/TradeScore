'use client';

import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    footer?: ReactNode;
    closeOnOverlay?: boolean;
    /**
     * Altura mínima da área de conteúdo (valor CSS). O modal cresce até caber o
     * conteúdo; quando o conteúdo é curto mas abre um popover para baixo (o
     * calendário de um DateRangePicker), o popover fica dentro da área com
     * rolagem e aparece cortado. Isto reserva o espaço dele.
     */
    contentMinHeight?: string;
}

export function Modal({
    isOpen,
    onClose,
    title,
    children,
    size = 'md',
    footer,
    closeOnOverlay = true,
    contentMinHeight,
}: ModalProps) {
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    const sizeClasses = {
        sm: 'max-w-md',
        md: 'max-w-2xl',
        lg: 'max-w-4xl',
        xl: 'max-w-6xl',
        full: 'max-w-[95vw]',
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4">
            {/* Overlay */}
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
                onClick={closeOnOverlay ? onClose : undefined}
            />
            {/* Modal */}
            <div
                className={`
          relative bg-white md:rounded-sm shadow-2xl w-full ${sizeClasses[size]}
          h-full md:h-auto md:max-h-[90vh] flex flex-col
          animate-in fade-in zoom-in-95 duration-200
        `}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 md:px-6 py-4 border-b border-light-400">
                    <h2 className="text-text-primary text-body-lg md:text-title-md">{title}</h2>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-text-secondary hover:text-text-secondary hover:bg-light-200 rounded-sm transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
                {/* Content */}
                <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 md:py-6" style={contentMinHeight ? { minHeight: contentMinHeight } : undefined}>
                    {children}
                </div>
                {/* Footer */}
                {footer && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 px-4 md:px-6 py-4 border-t border-light-400 bg-light-200">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}

interface ModalFooterProps {
    children?: React.ReactNode;
    onCancel?: () => void;
    onConfirm?: () => void;
    cancelLabel?: string;
    confirmLabel?: string;
    confirmVariant?: 'primary' | 'danger' | 'success';
    confirmLoading?: boolean;
    confirmDisabled?: boolean;
}

export function ModalFooter({
    children,
    onCancel,
    onConfirm,
    cancelLabel = 'Cancelar',
    confirmLabel = 'Confirmar',
    confirmVariant = 'primary',
    confirmLoading = false,
    confirmDisabled = false,
}: ModalFooterProps) {
    if (children) {
        return <>{children}</>;
    }
    return (
        <>
            {onCancel && (
                <Button variant="ghost" onClick={onCancel}>
                    {cancelLabel}
                </Button>
            )}
            {onConfirm && (
                <Button
                    variant={confirmVariant}
                    onClick={onConfirm}
                    loading={confirmLoading}
                    disabled={confirmDisabled}
                >
                    {confirmLabel}
                </Button>
            )}
        </>
    );
}