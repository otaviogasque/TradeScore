'use client';

import { useState, useEffect } from 'react';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { formatDate } from '@/lib/utils/formatters';
import { toast } from 'sonner';
import { MessageSquare, Send, Trash2 } from 'lucide-react';

interface NegotiationNote {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; name: string };
}

interface NegotiationNotesProps {
  negotiationId: string;
  currentUserId: string;
  isAdmin: boolean;
}

export function NegotiationNotes({ negotiationId, currentUserId, isAdmin }: NegotiationNotesProps) {
  const [notes, setNotes] = useState<NegotiationNote[]>([]);
  const [content, setContent] = useState('');
  const [isSending, setIsSending] = useState(false);

  const load = async () => {
    try {
      const data = await negotiationsService.listNotes(negotiationId);
      setNotes(data);
    } catch {
      // silently fail
    }
  };

  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [negotiationId]);

  const handleSend = async () => {
    const trimmed = content.trim();
    if (!trimmed) return;
    setIsSending(true);
    try {
      const note = await negotiationsService.createNote(negotiationId, trimmed);
      setNotes(prev => [...prev, note]);
      setContent('');
    } catch {
      toast.error('Erro ao salvar anotação');
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await negotiationsService.deleteNote(negotiationId, noteId);
      setNotes(prev => prev.filter(n => n.id !== noteId));
    } catch {
      toast.error('Erro ao excluir anotação');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="bg-white rounded-lg border-2 border-gray-300 p-6 mt-6">
      <div className="flex items-center gap-2 mb-4">
        <MessageSquare className="w-5 h-5 text-[#0066ff]" />
        <h2 className="text-gray-900 text-[18px] font-semibold">Anotações</h2>
        {notes.length > 0 && (
          <span className="text-[12px] text-[#71717a] bg-gray-100 px-2 py-0.5 rounded-full">
            {notes.length}
          </span>
        )}
      </div>

      {notes.length === 0 ? (
        <p className="text-[14px] text-[#71717a] mb-4">Nenhuma anotação ainda. Registre o primeiro contato abaixo.</p>
      ) : (
        <div className="space-y-3 mb-4 max-h-80 overflow-y-auto pr-1">
          {notes.map(note => (
            <div key={note.id} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-[#0066ff] text-white flex items-center justify-center text-[12px] font-semibold shrink-0">
                {note.user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 bg-gray-50 rounded-lg p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[13px] font-semibold text-[#202427]">{note.user.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[#71717a]">{formatDate(note.createdAt)}</span>
                    {(isAdmin || note.user.id === currentUserId) && (
                      <button
                        onClick={() => handleDelete(note.id)}
                        className="text-gray-400 hover:text-red-500 transition-colors"
                        title="Excluir anotação"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[14px] text-[#202427] whitespace-pre-wrap">{note.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escreva uma anotação… (Ctrl+Enter para enviar)"
          rows={2}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-[14px] resize-none focus:outline-none focus:border-[#0066ff] transition-colors"
        />
        <button
          onClick={handleSend}
          disabled={isSending || !content.trim()}
          className="px-4 py-2 bg-[#0066ff] text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
