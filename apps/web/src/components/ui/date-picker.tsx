import * as React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface DatePickerProps {
    value: string;
    onChange: (date: string) => void;
    className?: string;
    placeholder?: string;
}

export function DatePicker({
    value,
    onChange,
    className = '',
    placeholder = 'Selecione a data',
}: DatePickerProps) {
    const selectedDate = value ? new Date(value + 'T00:00:00') : undefined;

    const formatToISO = (date: Date) => {
        const year = date.getFullYear();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const handleSelect = (date: Date | undefined) => {
        if (date) onChange(formatToISO(date));
    };

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className={`w-full px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:border-[#0066ff] bg-white text-left flex items-center justify-between hover:border-gray-400 transition-colors ${className}`}
                >
                    <span className={selectedDate ? 'text-gray-900' : 'text-gray-400'}>
                        {selectedDate ? format(selectedDate, 'dd/MM/yyyy', { locale: ptBR }) : placeholder}
                    </span>
                    <CalendarIcon className="w-4 h-4 text-gray-500" />
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={handleSelect}
                    locale={ptBR}
                />
            </PopoverContent>
        </Popover>
    );
}
