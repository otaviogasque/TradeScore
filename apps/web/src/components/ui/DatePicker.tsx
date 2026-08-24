'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface DatePickerProps {
  value: string; // formato YYYY-MM-DD
  onChange: (date: string) => void;
  className?: string;
  placeholder?: string;
  /**
   * Rótulo flutuante, no mesmo padrão do FloatingLabelInput. Existe para este
   * componente poder substituir o `<input type="date">` nativo nos formulários:
   * o campo nativo mostra o formato conforme o idioma do NAVEGADOR, então em
   * máquina configurada em inglês a dica aparece como "dd/mm/yyyy" em pleno
   * formulário em português. Aqui o formato é sempre dd/mm/aaaa.
   */
  label?: string;
  /** Data máxima selecionável (YYYY-MM-DD) — dias depois dela ficam desabilitados. */
  max?: string;
  /** Data mínima selecionável (YYYY-MM-DD). */
  min?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}

export function DatePicker({
  value,
  onChange,
  className = '',
  placeholder = 'dd/mm/aaaa',
  label,
  max,
  min,
  error,
  required = false,
  disabled = false,
}: DatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [calendarPosition, setCalendarPosition] = useState({ top: 0, left: 0, width: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);

  // Parse value to Date object
  const selectedDate = value ? new Date(value + 'T00:00:00') : null;

  // Update calendar position when opened (e ao rolar/redimensionar, para
  // acompanhar o botão). Usa coordenadas de VIEWPORT + position:fixed no dropdown:
  // com position:absolute posicionado no fim do documento, o calendário aumentava
  // a altura da página e criava um espaço em branco no final (ver report do QA).
  useEffect(() => {
    if (!isOpen) return;
    const CALENDAR_HEIGHT = 360; // estimativa (navegação + dias + botão "Hoje")
    const updatePosition = () => {
      if (!buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      // Abre para cima quando não cabe embaixo e há mais espaço acima.
      const openUp = spaceBelow < CALENDAR_HEIGHT && rect.top > spaceBelow;
      setCalendarPosition({
        top: openUp ? Math.max(8, rect.top - CALENDAR_HEIGHT - 4) : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      });
    };
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Close picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedOutsideContainer = containerRef.current && !containerRef.current.contains(target);
      const clickedOutsideCalendar = calendarRef.current && !calendarRef.current.contains(target);
      
      if (clickedOutsideContainer && clickedOutsideCalendar) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Format date for display
  const formatDisplayDate = (date: Date | null) => {
    if (!date) return '';
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  // Format date to YYYY-MM-DD
  const formatToISO = (date: Date) => {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Get days in month
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days: (Date | null)[] = [];

    // Add empty cells for days before month starts
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }

    // Add days of month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }

    return days;
  };

  const handlePreviousMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const handleSelectDate = (date: Date) => {
    if (isDisabledDate(date)) return;
    onChange(formatToISO(date));
    setIsOpen(false);
  };

  /** Fora da faixa min/max — o dia aparece apagado e não aceita clique. */
  const isDisabledDate = (date: Date | null) => {
    if (!date) return false;
    const iso = formatToISO(date);
    if (max && iso > max) return true;
    if (min && iso < min) return true;
    return false;
  };

  const isSelectedDate = (date: Date | null) => {
    if (!date || !selectedDate) return false;
    return date.toDateString() === selectedDate.toDateString();
  };

  const isToday = (date: Date | null) => {
    if (!date) return false;
    const today = new Date();
    return date.toDateString() === today.toDateString();
  };

  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const days = getDaysInMonth(currentMonth);

  // Com rótulo, o campo cresce para a altura dos demais do formulário (48px) e o
  // rótulo pousa sobre a borda — mesmo padrão do FloatingLabelInput, para os campos
  // de um formulário não ficarem de tamanhos diferentes lado a lado.
  const comRotulo = !!label;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Input */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`w-full rounded-sm focus:outline-none bg-white text-left flex items-center justify-between transition-colors
          ${comRotulo ? 'h-12 px-4 border-2 text-body-lg' : 'px-2 py-1 border'}
          ${error ? 'border-status-red' : isOpen ? 'border-[#0066ff]' : 'border-light-400'}
          ${disabled ? 'bg-light-200 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span className={selectedDate ? 'text-text-primary' : 'text-text-secondary'}>
          {selectedDate ? formatDisplayDate(selectedDate) : placeholder}
        </span>
        <Calendar className="w-4 h-4 text-text-secondary" />
      </button>

      {/* Rótulo pousado sobre a borda — left-5 e fundo branco recortando a linha,
          igual ao FloatingLabelInput. Fica sempre "flutuado": um seletor de data
          nunca está visualmente vazio (mostra dd/mm/aaaa como dica). */}
      {label && (
        <label className="absolute left-5 -top-2 px-1 bg-white pointer-events-none z-10 text-caption text-text-secondary">
          {label}{required && <span className="text-status-red"> *</span>}
        </label>
      )}
      {error && <p className="mt-1 ml-1 text-caption text-status-red">{error}</p>}

      {/* Calendar Dropdown - Using Portal */}
      {isOpen && createPortal(
        <div 
          ref={calendarRef}
          style={{
            position: 'fixed',
            top: `${calendarPosition.top}px`,
            left: `${calendarPosition.left}px`,
            minWidth: '280px',
            zIndex: 9999
          }}
          className="bg-white border border-light-400 rounded-sm shadow-lg p-3"
        >
          {/* Month Navigation */}
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={handlePreviousMonth}
              className="p-1 hover:bg-light-200 rounded-sm transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-text-secondary" />
            </button>
            <span className="text-body-md-semi text-text-primary">
              {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 hover:bg-light-200 rounded-sm transition-colors"
            >
              <ChevronRight className="w-5 h-5 text-text-secondary" />
            </button>
          </div>

          {/* Week Days */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {weekDays.map(day => (
              <div key={day} className="text-center text-caption text-text-secondary py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {days.map((date, index) => {
              if (!date) {
                return <div key={`empty-${index}`} className="aspect-square" />;
              }

              const selected = isSelectedDate(date);
              const today = isToday(date);
              const bloqueado = isDisabledDate(date);

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => handleSelectDate(date)}
                  disabled={bloqueado}
                  className={`
                    aspect-square flex items-center justify-center rounded-sm text-body-md-semi transition-colors
                    ${bloqueado
                      ? 'text-text-secondary opacity-30 cursor-not-allowed'
                      : selected
                      ? 'bg-black text-white'
                      : today
                      ? 'bg-brand/10 text-brand hover:bg-brand'
                      : 'text-text-primary hover:bg-light-200'
                    }
                  `}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          {/* Today Button */}
          <button
            type="button"
            onClick={() => handleSelectDate(new Date())}
            className="w-full mt-3 py-1.5 text-body-md text-brand hover:bg-brand/10 rounded-sm transition-colors"
          >
            Hoje
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}
