'use client';

import { useState } from 'react';
import { FileText, Search, X, Plus, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface StickyNote {
    id: string;
    userId: string;
    date: string;
    author: string;
    content: string;
}

interface CustomerNotesModalProps {
    isOpen: boolean;
    onClose: () => void;
    stickyNotes: StickyNote[];
    getRoleColor: (author: string) => { bg: string; text: string; border: string };
    onSaveNote: (note: string) => Promise<void>;
    onDeleteNote?: (noteId: string) => Promise<void>;
    currentUser?: { id: string; role: string };
}

export function CustomerNotesModal({ isOpen, onClose, stickyNotes, getRoleColor, onSaveNote, onDeleteNote, currentUser }: CustomerNotesModalProps) {
    const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
    const [newNote, setNewNote] = useState('');
    const [searchNotes, setSearchNotes] = useState('');
    const [visibleNotesCount, setVisibleNotesCount] = useState(6);
    const [expandedNoteIndex, setExpandedNoteIndex] = useState<number | null>(null);

    if (!isOpen) return null;

    const filteredNotes = stickyNotes.filter(note => {
        if (!searchNotes.trim()) return true;
        const s = searchNotes.toLowerCase();
        return note.content.toLowerCase().includes(s) || note.author.toLowerCase().includes(s) || note.date.toLowerCase().includes(s);
    }).reverse();

    const handleClose = () => {
        setNewNote('');
        setExpandedNoteIndex(null);
        setSearchNotes('');
        setActiveTab('active');
        setVisibleNotesCount(6);
        onClose();
    };

    const handleSave = async () => {
        if (!newNote.trim()) return;
        await onSaveNote(newNote);
        setNewNote('');
    };

    const handleDelete = async (e: React.MouseEvent, noteId: string) => {
        e.stopPropagation();
        if (!onDeleteNote) return;
        if (!confirm('Tem certeza que deseja deletar esta nota?')) return;
        await onDeleteNote(noteId);
    };

    const canDelete = (note: StickyNote) => {
        if (!currentUser || !onDeleteNote) return false;
        return currentUser.role === 'admin' || currentUser.role === 'gestor' || currentUser.id === note.userId;
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-gray-900">Notas do Aluno</h2>
                        <button onClick={handleClose} className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="flex gap-2 mb-4 border-b border-gray-200">
                        <button
                            onClick={() => { setActiveTab('active'); setExpandedNoteIndex(null); }}
                            className={`px-4 py-2 text-sm transition-colors ${activeTab === 'active' ? 'text-[#0066ff] border-b-2 border-[#0066ff] font-semibold' : 'text-gray-600 hover:text-gray-900'}`}
                        >
                            Nova Nota
                        </button>
                        <button
                            onClick={() => { setActiveTab('history'); setExpandedNoteIndex(null); setVisibleNotesCount(6); }}
                            className={`px-4 py-2 text-sm transition-colors ${activeTab === 'history' ? 'text-[#0066ff] border-b-2 border-[#0066ff] font-semibold' : 'text-gray-600 hover:text-gray-900'}`}
                        >
                            Histórico de Notas ({stickyNotes.length})
                        </button>
                    </div>

                    {activeTab === 'active' && (
                        <div className="pt-4">
                            <div className="flex items-center justify-between mb-2">
                                <label className="block text-gray-700 text-sm">Escreva sua observação</label>
                                <span className="text-xs text-gray-500">{newNote.length}/500 caracteres</span>
                            </div>
                            <textarea
                                value={newNote}
                                onChange={(e) => { if (e.target.value.length <= 500) setNewNote(e.target.value); }}
                                maxLength={500}
                                className="w-full px-4 py-3 border-2 border-gray-300 rounded-md bg-white text-gray-900 min-h-[300px] focus:outline-none focus:border-[#0066ff] transition-colors"
                                placeholder="Digite sua observação (máximo 500 caracteres)..."
                            />
                            <div className="flex gap-3 justify-end mt-4 pt-4 border-t">
                                <Button variant="outline" icon={X} onClick={handleClose}>Cancelar</Button>
                                <Button variant="primary" icon={Plus} onClick={handleSave} disabled={!newNote.trim()}>Adicionar Nota</Button>
                            </div>
                        </div>
                    )}

                    {activeTab === 'history' && (
                        <div className="pt-4">
                            {stickyNotes.length > 0 && (
                                <div className="mb-4 flex gap-2">
                                    <div className="flex-1 relative">
                                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                                        <input
                                            type="text"
                                            value={searchNotes}
                                            onChange={(e) => setSearchNotes(e.target.value)}
                                            placeholder="Buscar notas por texto, autor ou data..."
                                            className="w-full pl-10 pr-4 py-2 border-2 border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:border-[#0066ff] transition-colors"
                                        />
                                    </div>
                                    {searchNotes && (
                                        <button onClick={() => setSearchNotes('')} className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors">
                                            Limpar
                                        </button>
                                    )}
                                </div>
                            )}

                            {filteredNotes.slice(0, visibleNotesCount).length > 0 && (
                                <div className="mb-6 space-y-2">
                                    {filteredNotes.slice(0, visibleNotesCount).map((note, index) => {
                                        const color = getRoleColor(note.author);
                                        const isExpanded = expandedNoteIndex === index;
                                        return (
                                            <div
                                                key={index}
                                                onClick={() => setExpandedNoteIndex(isExpanded ? null : index)}
                                                className="cursor-pointer transition-all duration-200 hover:shadow-lg group relative"
                                                style={{
                                                    backgroundColor: color.bg,
                                                    borderLeft: `4px solid ${color.border}`,
                                                    boxShadow: isExpanded
                                                        ? '0 8px 16px rgba(0,0,0,0.12), 0 2px 4px rgba(0,0,0,0.08)'
                                                        : '0 2px 8px rgba(0,0,0,0.08)',
                                                    transform: isExpanded ? 'translateY(-2px)' : 'translateY(0)',
                                                }}
                                            >
                                                <div className="p-2.5 rounded-r-lg">
                                                    {!isExpanded && (
                                                        <div>
                                                            <div className="flex items-start justify-between gap-3 mb-0.5">
                                                                <p className="text-sm font-semibold" style={{ color: '#1F2937' }}>{note.author}</p>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="text-xs" style={{ color: '#6B7280' }}>{note.date}</p>
                                                                    {canDelete(note) && (
                                                                        <button
                                                                            onClick={(e) => handleDelete(e, note.id)}
                                                                            className="p-1 text-gray-400 hover:text-red-500 transition-colors rounded"
                                                                            title="Deletar nota"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    )}
                                                                    <ChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600 transition-colors" />
                                                                </div>
                                                            </div>
                                                            <p className="text-sm line-clamp-2" style={{ color: '#4B5563' }}>{note.content}</p>
                                                        </div>
                                                    )}
                                                    {isExpanded && (
                                                        <div>
                                                            <div className="flex items-start justify-between gap-3 mb-2">
                                                                <p className="font-semibold" style={{ color: '#1F2937' }}>{note.author}</p>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="text-xs" style={{ color: '#6B7280' }}>{note.date}</p>
                                                                    {canDelete(note) && (
                                                                        <button
                                                                            onClick={(e) => handleDelete(e, note.id)}
                                                                            className="p-1 text-gray-400 hover:text-red-500 transition-colors rounded"
                                                                            title="Deletar nota"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    )}
                                                                    <ChevronUp className="w-4 h-4 text-gray-600" />
                                                                </div>
                                                            </div>
                                                            <div className="px-2.5 py-1.5 bg-white/50 rounded-lg">
                                                                <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: '#374151' }}>{note.content}</p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {filteredNotes.length > visibleNotesCount && (
                                <div className="text-center mb-6">
                                    <button
                                        onClick={() => setVisibleNotesCount(prev => prev + 6)}
                                        className="px-6 py-2 border-2 border-[#0066ff] text-[#0066ff] rounded-md hover:bg-blue-50 transition-colors"
                                    >
                                        Ver Mais ({filteredNotes.length - visibleNotesCount} notas restantes)
                                    </button>
                                </div>
                            )}

                            {stickyNotes.length === 0 && (
                                <div className="text-center py-8 text-gray-500">
                                    <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                                    <p>Nenhuma nota adicionada ainda</p>
                                </div>
                            )}

                            {filteredNotes.length === 0 && stickyNotes.length > 0 && (
                                <div className="text-center py-8 text-gray-500">
                                    <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
                                    <p>Nenhuma nota encontrada com os critérios de busca</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
