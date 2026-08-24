'use client';

import { useState } from 'react';
import { FileText, Search, X, Plus, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Tabs } from '@/components/ui/Tabs';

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
            <div className="bg-white rounded-sm shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-text-primary">Notas do Aluno</h2>
                        <button onClick={handleClose} className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors" title="Fechar">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <Tabs
                        className="mb-4"
                        activeId={activeTab}
                        tabs={[
                            { id: 'active', label: 'Nova Nota' },
                            { id: 'history', label: `Histórico de Notas (${stickyNotes.length})` },
                        ]}
                        onChange={(id) => {
                            setActiveTab(id);
                            setExpandedNoteIndex(null);
                            if (id === 'history') setVisibleNotesCount(6);
                        }}
                    />

                    {activeTab === 'active' && (
                        <div className="pt-4">
                            <div className="flex items-center justify-between mb-2">
                                <label className="block text-text-primary text-body-md">Escreva sua observação</label>
                                <span className="text-caption text-text-secondary">{newNote.length}/500 caracteres</span>
                            </div>
                            <textarea
                                value={newNote}
                                onChange={(e) => { if (e.target.value.length <= 500) setNewNote(e.target.value); }}
                                maxLength={500}
                                className="w-full px-4 py-3 border-2 border-light-400 rounded-sm bg-white text-text-primary min-h-[300px] focus:outline-none focus:border-[#0066ff] transition-colors"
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
                                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-text-secondary" />
                                        <input
                                            type="text"
                                            value={searchNotes}
                                            onChange={(e) => setSearchNotes(e.target.value)}
                                            placeholder="Buscar notas por texto, autor ou data..."
                                            className="w-full pl-10 pr-4 py-2 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:border-[#0066ff] transition-colors"
                                        />
                                    </div>
                                    {searchNotes && (
                                        <button onClick={() => setSearchNotes('')} className="px-4 py-2 border border-light-400 text-text-primary rounded-sm hover:bg-light-200 transition-colors">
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
                                                <div className="p-2.5 rounded-r-sm">
                                                    {!isExpanded && (
                                                        <div>
                                                            <div className="flex items-start justify-between gap-3 mb-0.5">
                                                                <p className="text-body-md-semi" style={{ color: '#000000' }}>{note.author}</p>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="text-caption" style={{ color: '#808080' }}>{note.date}</p>
                                                                    {canDelete(note) && (
                                                                        <button
                                                                            onClick={(e) => handleDelete(e, note.id)}
                                                                            className="p-1 text-text-secondary hover:text-black transition-colors rounded-sm"
                                                                            title="Deletar nota"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    )}
                                                                    <ChevronDown className="w-4 h-4 text-text-secondary group-hover:text-text-secondary transition-colors" />
                                                                </div>
                                                            </div>
                                                            <p className="text-body-md line-clamp-2" style={{ color: '#808080' }}>{note.content}</p>
                                                        </div>
                                                    )}
                                                    {isExpanded && (
                                                        <div>
                                                            <div className="flex items-start justify-between gap-3 mb-2">
                                                                <p className="text-body-md-semi" style={{ color: '#000000' }}>{note.author}</p>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="text-caption" style={{ color: '#808080' }}>{note.date}</p>
                                                                    {canDelete(note) && (
                                                                        <button
                                                                            onClick={(e) => handleDelete(e, note.id)}
                                                                            className="p-1 text-text-secondary hover:text-black transition-colors rounded-sm"
                                                                            title="Deletar nota"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    )}
                                                                    <ChevronUp className="w-4 h-4 text-text-secondary" />
                                                                </div>
                                                            </div>
                                                            <div className="px-2.5 py-1.5 bg-white/50 rounded-sm">
                                                                <p className="text-body-md whitespace-pre-wrap leading-relaxed" style={{ color: '#808080' }}>{note.content}</p>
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
                                        className="px-6 py-2 border-2 border-[#0066ff] text-brand rounded-sm hover:bg-brand/10 transition-colors"
                                    >
                                        Ver Mais ({filteredNotes.length - visibleNotesCount} notas restantes)
                                    </button>
                                </div>
                            )}

                            {stickyNotes.length === 0 && (
                                <div className="text-center py-8 text-text-secondary">
                                    <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                                    <p>Nenhuma nota adicionada ainda</p>
                                </div>
                            )}

                            {filteredNotes.length === 0 && stickyNotes.length > 0 && (
                                <div className="text-center py-8 text-text-secondary">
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
