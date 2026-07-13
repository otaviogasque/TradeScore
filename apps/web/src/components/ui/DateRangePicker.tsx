'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface DateRangePickerProps {
  label?: string;
  startDate: string;
  endDate: string;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  placeholder?: string;
  className?: string;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  label = '',
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  placeholder = '',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [tempStartDate, setTempStartDate] = useState<Date | null>(startDate ? new Date(startDate) : null);
  const [tempEndDate, setTempEndDate] = useState<Date | null>(endDate ? new Date(endDate) : null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Format display value
  const getDisplayValue = () => {
    if (startDate && endDate) {
      const start = new Date(startDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const end = new Date(endDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `${start} - ${end}`;
    } else if (startDate) {
      const start = new Date(startDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `${start} - ...`;
    } else if (endDate) {
      const end = new Date(endDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `... - ${end}`;
    }
    return '';
  };

  const hasValue = startDate !== '' || endDate !== '';
  const isLabelFloating = isFocused || hasValue || isOpen;

  // Sync temp dates with props when they change externally
  useEffect(() => {
    if (!isOpen) {
      setTempStartDate(startDate ? new Date(startDate) : null);
      setTempEndDate(endDate ? new Date(endDate) : null);
    }
  }, [startDate, endDate, isOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setIsFocused(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Get days in month
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days: (Date | null)[] = [];
    
    // Add empty slots for days before month starts
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    
    // Add all days in month
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }
    
    return days;
  };

  const formatDateToString = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const isSameDay = (date1: Date | null, date2: Date | null): boolean => {
    if (!date1 || !date2) return false;
    return date1.getFullYear() === date2.getFullYear() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getDate() === date2.getDate();
  };

  const isInRange = (date: Date): boolean => {
    if (!tempStartDate || !tempEndDate) return false;
    return date >= tempStartDate && date <= tempEndDate;
  };

  const handleDayClick = (date: Date) => {
    if (!tempStartDate || (tempStartDate && tempEndDate)) {
      // Start new selection
      setTempStartDate(date);
      setTempEndDate(null);
    } else {
      // Complete selection
      if (date < tempStartDate) {
        setTempEndDate(tempStartDate);
        setTempStartDate(date);
      } else {
        setTempEndDate(date);
      }
    }
  };

  const handleClear = () => {
    setTempStartDate(null);
    setTempEndDate(null);
    onStartDateChange('');
    onEndDateChange('');
  };

  const handleApply = () => {
    if (tempStartDate) {
      onStartDateChange(formatDateToString(tempStartDate));
    } else {
      onStartDateChange('');
    }
    
    if (tempEndDate) {
      onEndDateChange(formatDateToString(tempEndDate));
    } else {
      onEndDateChange('');
    }
    
    setIsOpen(false);
    setIsFocused(false);
  };

  const previousMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const days = getDaysInMonth(currentMonth);

  return (
    <div ref={containerRef} className={`relative min-w-[240px] ${className}`}>
      {/* Input Field */}
      <div
        onClick={() => {
          setIsOpen(!isOpen);
          setIsFocused(true);
          if (!isOpen) {
            setTempStartDate(startDate ? new Date(startDate) : null);
            setTempEndDate(endDate ? new Date(endDate) : null);
          }
        }}
        className={`
          w-full h-12 px-4 border-2 rounded-md
          cursor-pointer
          transition-all duration-200
          bg-white
          flex items-center justify-between gap-2
          ${isFocused || isOpen ? 'border-[#0066ff]' : 'border-gray-300'}
        `}
      >
        <span
          title={getDisplayValue() || placeholder}
          className={`${hasValue ? 'text-gray-900' : 'text-gray-400'} text-sm whitespace-nowrap overflow-hidden text-ellipsis min-w-0 flex-1`}
        >
          {getDisplayValue() || placeholder}
        </span>
        <Calendar className={`w-5 h-5 flex-shrink-0 ${isFocused || isOpen ? 'text-[#0066ff]' : 'text-gray-400'}`} />
      </div>

      {/* Floating Label */}
      {label && (
        <label
          className={`
            absolute left-3 transition-all duration-200 pointer-events-none
            ${isLabelFloating
              ? '-top-2.5 text-xs px-1 bg-white'
              : 'top-1/2 -translate-y-1/2 text-base'
            }
            ${isFocused || isOpen ? 'text-[#0066ff]' : 'text-gray-600'}
          `}
        >
          {label}
        </label>
      )}

      {/* Dropdown Calendar */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 md:right-auto mt-2 bg-white border-2 border-[#0066ff] rounded-md shadow-lg z-50 p-4 md:w-96 max-w-full">
          {/* Selected Range Display */}
          {(tempStartDate || tempEndDate) && (
            <div className="mb-3 p-2 bg-blue-50 rounded text-center">
              <div className="text-xs text-gray-600 mb-1">Período Selecionado</div>
              <div className="text-sm font-semibold text-[#0066ff]">
                {tempStartDate ? new Date(tempStartDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '...'} 
                {' - '}
                {tempEndDate ? new Date(tempEndDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '...'}
              </div>
            </div>
          )}

          {/* Month Navigation */}
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={previousMonth}
              className="p-1 hover:bg-gray-100 rounded transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-gray-600" />
            </button>
            <span className="font-semibold text-gray-900">
              {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 hover:bg-gray-100 rounded transition-colors"
            >
              <ChevronRight className="w-5 h-5 text-gray-600" />
            </button>
          </div>

          {/* Day Names */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {dayNames.map(day => (
              <div key={day} className="text-center text-xs font-semibold text-gray-600 py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Days */}
          <div className="grid grid-cols-7 gap-1 mb-4">
            {days.map((day, index) => {
              if (!day) {
                return <div key={`empty-${index}`} />;
              }

              const isStart = isSameDay(day, tempStartDate);
              const isEnd = isSameDay(day, tempEndDate);
              const inRange = isInRange(day);
              const isToday = isSameDay(day, new Date());

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => handleDayClick(day)}
                  className={`
                    aspect-square p-1 text-sm rounded transition-colors
                    ${isStart || isEnd
                      ? 'bg-[#0066ff] text-white font-semibold'
                      : inRange
                      ? 'bg-blue-100 text-[#0066ff]'
                      : isToday
                      ? 'border border-[#0066ff] text-[#0066ff]'
                      : 'text-gray-700 hover:bg-gray-100'
                    }
                  `}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>

          {/* Selection Info */}
          {tempStartDate && !tempEndDate && (
            <div className="text-xs text-gray-600 text-center mb-2 py-2 bg-blue-50 rounded">
              Selecione a data final do período
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-2 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={handleClear}
              className="flex-1 px-3 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!tempStartDate && !tempEndDate}
              className="flex-1 px-3 py-2 text-sm bg-[#0066ff] text-white rounded-md hover:bg-[#0052cc] transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              Aplicar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
