'use client';

import { useState, useEffect } from 'react';
import { User, UserRole } from '@/types';
import { getUsers, setUsers, fetchUsers, addActivityLog } from '@/utils/storage';
import { usersService } from '@/features/users/services/users.service';
import { canCreateInModule, canEditInModule } from '@/utils/permissions';
import { getRoleLabel } from '@/utils/formatters';
import { Plus, X, Edit2, ChevronLeft, ChevronRight } from 'lucide-react';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Button } from '@/components/ui/Button';

interface UsersProps {
    currentUser: User;
}

export function Users({ currentUser }: UsersProps) {
    const [users, setUsersState] = useState<User[]>(getUsers());
    const [showModal, setShowModal] = useState(false);

    useEffect(() => {
        fetchUsers().then(data => setUsersState(data)).catch(() => {});
    }, []);
    const [editingUser, setEditingUser] = useState<User | null>(null);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        role: 'operador' as UserRole,
        department: '',
        ddi: '+55',
        phone: '',
    });

    const handleCreate = () => {
        setEditingUser(null);
        setFormData({
            name: '',
            email: '',
            password: '',
            role: 'operador',
            department: '',
            ddi: '+55',
            phone: '',
        });
        setShowModal(true);
    };

    const handleEdit = (user: User) => {
        setEditingUser(user);
        setFormData({
            name: user.name,
            email: user.email,
            password: '',
            role: user.role,
            department: user.department || '',
            ddi: user.ddi || '+55',
            phone: user.phone || '',
        });
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            if (editingUser) {
                const payload: any = {
                    name: formData.name,
                    email: formData.email,
                    role: formData.role,
                    department: formData.department || undefined,
                    ddi: formData.ddi || undefined,
                    phone: formData.phone || undefined,
                };
                if (formData.password) payload.password = formData.password;

                await usersService.update(editingUser.id, payload);
                addActivityLog({
                    action: 'Editar',
                    module: 'usuários',
                    entityId: editingUser.id,
                    details: `Editado usuário: ${formData.name}`,
                });
            } else {
                const newUser = await usersService.create({
                    name: formData.name,
                    email: formData.email,
                    password: formData.password,
                    role: formData.role,
                    department: formData.department || undefined,
                    ddi: formData.ddi || undefined,
                    phone: formData.phone || undefined,
                });
                addActivityLog({
                    action: 'Criar',
                    module: 'usuários',
                    entityId: newUser.id,
                    details: `Criado novo usuário: ${newUser.name}`,
                });
            }

            const fresh = await fetchUsers();
            setUsers(fresh);
            setUsersState(fresh);
        } catch (err: any) {
            console.error('Erro ao salvar usuário:', err);
            alert('Erro ao salvar usuário. Verifique os dados e tente novamente.');
        }

        setShowModal(false);
    };

    const formatBirthDate = (date?: string) => {
        if (!date) return '-';
        const [year, month, day] = date.split('-');
        return `${year}-${month}-${day}`;
    };

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = users.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(users.length / itemsPerPage);

    const handlePageChange = (pageNumber: number) => {
        setCurrentPage(pageNumber);
    };

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Usuários</h1>
                    <p className="text-gray-600">Gestão de equipe e permissões</p>
                </div>

                <Button variant="primary" size="md" icon={Plus} onClick={handleCreate}>
                    Novo Usuário
                </Button>
            </div>

            {/* Pagination Info and Controls */}
            <div className="mb-4 flex items-center justify-between">
                <p className="text-gray-600">
                    Exibindo <span className="font-semibold text-gray-900">{currentItems.length}</span> de <span className="font-semibold text-gray-900">{users.length}</span> resultado(s)
                </p>

                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label className="text-gray-600 text-sm">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => {
                                setItemsPerPage(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
                        >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                        </select>
                    </div>

                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                                disabled={currentPage === 1}
                                className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </button>

                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (currentPage <= 3) {
                                    pageNum = i + 1;
                                } else if (currentPage >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = currentPage - 2 + i;
                                }

                                return (
                                    <button
                                        key={pageNum}
                                        onClick={() => setCurrentPage(pageNum)}
                                        className={`px-4 py-2 border rounded-md ${currentPage === pageNum
                                                ? 'bg-[#0066ff] text-white border-[#0066ff]'
                                                : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                                            }`}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}

                            <button
                                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Users Table */}
            <div className="bg-white rounded-lg shadow overflow-hidden">
                <table className="w-full text-sm">
                    <thead className="bg-white border-b border-gray-200">
                        <tr>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Nome</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">E-mail</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Time</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Função</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">DDI</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Telefone</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {currentItems.map(user => (
                            <tr key={user.id} className="hover:bg-gray-50">
                                <td className="px-6 py-4 text-gray-900">{user.name}</td>
                                <td className="px-6 py-4 text-gray-900">{user.email}</td>
                                <td className="px-6 py-4 text-gray-900">{user.department || '-'}</td>
                                <td className="px-6 py-4 text-gray-900">{getRoleLabel(user.role)}</td>
                                <td className="px-6 py-4 text-gray-900">{user.ddi || '-'}</td>
                                <td className="px-6 py-4 text-gray-900">{user.phone || '-'}</td>
                                <td className="px-6 py-4">
                                    <button
                                        onClick={() => handleEdit(user)}
                                        className="px-3 py-2 text-[#0066ff] hover:bg-blue-50 rounded-lg uppercase text-sm transition-colors"
                                    >
                                        Editar
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg max-w-3xl w-full">
                        <div className="p-8">
                            <h2 className="text-gray-900 mb-6">
                                {editingUser ? 'Editar Usuário' : 'Criar novo usuário'}
                            </h2>

                            <form onSubmit={handleSubmit} className="space-y-6">
                                <div className="grid grid-cols-2 gap-4">
                                    <FloatingLabelInput
                                        label="Nome"
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        required
                                    />
                                    <FloatingLabelInput
                                        label="E-mail"
                                        type="email"
                                        value={formData.email}
                                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                        required
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <FloatingLabelInput
                                        label="Time"
                                        type="text"
                                        value={formData.department}
                                        onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                                        required
                                        placeholder="Ex: Cobrança, Vendas, Atendimento"
                                    />
                                    <FloatingLabelSelect
                                        label="Função"
                                        value={formData.role}
                                        onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                                        required
                                    >
                                        <option value="operador">Operador</option>
                                        <option value="gestor">Gestor</option>
                                        <option value="admin">Administrador</option>
                                    </FloatingLabelSelect>
                                </div>

                                <div className="grid grid-cols-3 gap-4">
                                    <FloatingLabelSelect
                                        label="DDI"
                                        value={formData.ddi}
                                        onChange={(e) => setFormData({ ...formData, ddi: e.target.value })}
                                        required
                                    >
                                        <option value="+55">+55 (Brasil)</option>
                                        <option value="+1">+1 (EUA/Canadá)</option>
                                        <option value="+351">+351 (Portugal)</option>
                                        <option value="+54">+54 (Argentina)</option>
                                        <option value="+56">+56 (Chile)</option>
                                    </FloatingLabelSelect>

                                    <div className="col-span-2">
                                        <FloatingLabelInput
                                            label="Telefone"
                                            type="tel"
                                            value={formData.phone}
                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                            placeholder="(11) 99999-9999"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <FloatingLabelInput
                                        label={editingUser ? 'Nova Senha (deixe em branco para manter a atual)' : 'Senha'}
                                        type="password"
                                        value={formData.password}
                                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                        required={!editingUser}
                                        placeholder="••••••••"
                                    />
                                </div>

                                <div className="flex gap-3 justify-end pt-4 border-t">
                                    <Button type="button" variant="outline" icon={X} onClick={() => setShowModal(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="primary" icon={Plus}>
                                        {editingUser ? 'Salvar' : 'Criar'}
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}