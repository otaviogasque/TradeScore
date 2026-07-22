'use client';

import { useState, useEffect, useRef } from 'react';
import { User, UserRole } from '@/features/users/types/user.types';
import { usersService } from '@/features/users/services/users.service';
import { auditService } from '@/features/audit/services/audit.service';
import { validateUserForm, UserFormErrors } from '@/features/users/schemas/user-schema';
import { toast } from 'sonner';
import { canCreateInModule, canEditInModule } from '@/lib/utils/permissions';
import { getRoleLabel } from '@/lib/utils/formatters';
import { Plus, X, ChevronLeft, ChevronRight, Copy, Check, RefreshCw, Shield, Search } from 'lucide-react';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Button } from '@/components/ui/Button';

interface UsersProps {
    currentUser: User;
    // Chamado quando o DEV edita a PRÓPRIA conta (ex.: trocar de papel pra
    // testar outro perfil e depois voltar a ser dev) — sem isso, currentUser
    // (lido do localStorage uma única vez no carregamento da página) fica
    // desatualizado e telas como esta continuam achando que o usuário ainda
    // tem o papel antigo até um novo login.
    onSelfUpdate?: (user: User) => void;
}

// Espelha EXATAMENTE apps/api/src/modules/users/domain/user-permissions.ts
// (DEFAULT_PERMISSIONS) — nunca diverge daqui pra frente, porque agora é o que
// o backend de fato aplica quando não existe exceção individual pro usuário.
const DEFAULT_PERMISSIONS: Record<string, Record<string, boolean>> = {
    admin: { create_negotiation: true, generate_links: true, mark_adimplente: true, delete_negotiation: true, manage_users: true, view_reports: true },
    dev: { create_negotiation: true, generate_links: true, mark_adimplente: true, delete_negotiation: true, manage_users: true, view_reports: true },
    gestor: { create_negotiation: true, generate_links: true, mark_adimplente: true, delete_negotiation: false, manage_users: true, view_reports: true },
    operador: { create_negotiation: true, generate_links: false, mark_adimplente: false, delete_negotiation: false, manage_users: false, view_reports: false },
};

const PERMISSION_LABELS: Record<string, string> = {
    create_negotiation: 'Criar Negociação',
    generate_links: 'Gerar Links de Pagamento',
    mark_adimplente: 'Marcar como Adimplente',
    delete_negotiation: 'Excluir Negociação',
    // Renomeado: essa chave só controla se a pessoa VÊ a lista de usuários —
    // editar (papel, dados, permissões) é exclusivo de DEV/ADMIN por regra de
    // negócio, não mais algo que essa exceção individual possa conceder.
    manage_users: 'Visualizar Usuários',
    view_reports: 'Visualizar Relatórios',
};

function secureRandom(max: number): number {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    return array[0] % max;
}

function generateTempPassword(): string {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    const symbols = '@#$!';
    const all = upper + lower + digits + symbols;
    const pick = (s: string) => s[secureRandom(s.length)];
    const base = [pick(upper), pick(lower), pick(digits), pick(symbols)];
    for (let i = 0; i < 6; i++) base.push(pick(all));
    // Fisher-Yates com fonte segura
    for (let i = base.length - 1; i > 0; i--) {
        const j = secureRandom(i + 1);
        [base[i], base[j]] = [base[j], base[i]];
    }
    return base.join('');
}

const ALLOWED_DEPARTMENTS = ['tei', 'cobrança', 'cobranca'];
const isVisible = (u: User) =>
    ALLOWED_DEPARTMENTS.some(d => (u.department ?? '').toLowerCase() === d) ||
    u.role === 'admin';

export function Users({ currentUser, onSelfUpdate }: UsersProps) {
    const [users, setUsersState] = useState<User[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [isResettingPassword, setIsResettingPassword] = useState(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const fetchUsers = (q?: string) => {
        usersService.list(1, 1000, q)
            .then((res: any) => {
                const all: User[] = Array.isArray(res) ? res : (res?.data ?? []);
                const filtered = all
                    .filter(isVisible)
                    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
                setUsersState(filtered);
                setCurrentPage(1);
            })
            .catch(() => {});
    };

    useEffect(() => {
        fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleSearchChange = (value: string) => {
        setSearch(value);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            fetchUsers(value || undefined);
        }, 300);
    };

    const [editingUser, setEditingUser] = useState<User | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        role: 'operador' as UserRole,
        department: '',
        ddi: '+55',
        phone: '',
        isActive: true,
        requirePasswordChange: false,
        permissions: {} as Record<string, boolean>,
    });
    // Só as chaves que o DEV de fato clicou aqui viram exceção salva — nunca
    // um diff contra o snapshot de abertura, porque trocar a Função já reseta
    // formData.permissions inteiro pro padrão do novo papel (ver o onChange de
    // "Função" abaixo), e isso sozinho não deve gerar override nenhum. Resetado
    // ao abrir o modal e a cada troca de Função.
    const [touchedPermissions, setTouchedPermissions] = useState<Set<string>>(new Set());
    const [formErrors, setFormErrors] = useState<UserFormErrors>({});

    const handleCreate = () => {
        const tempPassword = generateTempPassword();
        setEditingUser(null);
        setRevealedPassword(null);
        setFormData({
            name: '',
            email: '',
            password: tempPassword,
            role: 'operador',
            department: '',
            ddi: '+55',
            phone: '',
            isActive: true,
            requirePasswordChange: false,
            permissions: { ...DEFAULT_PERMISSIONS['operador'] },
        });
        setTouchedPermissions(new Set());
        setFormErrors({});
        setShowModal(true);
    };

    const handleEdit = (user: User) => {
        setEditingUser(user);
        setRevealedPassword(null);
        setFormData({
            name: user.name,
            email: user.email,
            password: '',
            role: user.role,
            department: user.department || '',
            ddi: user.ddi || '+55',
            phone: user.phone || '',
            isActive: user.status !== 'INACTIVE',
            requirePasswordChange: false,
            permissions: { ...(user.effectivePermissions ?? {}) },
        });
        setTouchedPermissions(new Set());
        setFormErrors({});
        setShowModal(true);
    };

    const handleCopyPassword = (pwd: string) => {
        navigator.clipboard.writeText(pwd).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleResetPassword = async () => {
        if (!editingUser) return;
        if (!confirm(`Resetar a senha de ${editingUser.name}? Uma nova senha temporária será gerada.`)) return;
        const newPassword = generateTempPassword();
        setIsResettingPassword(true);
        try {
            await usersService.update(editingUser.id, { password: newPassword });
            setRevealedPassword(newPassword);
            auditService.create({
                action: 'Resetar Senha',
                module: 'usuários',
                entityId: editingUser.id,
                details: `Senha resetada para: ${editingUser.name}`,
            });
        } catch {
            toast.error('Erro ao resetar senha. Tente novamente.');
        } finally {
            setIsResettingPassword(false);
        }
    };

    const handleSubmit = async (e: React.SyntheticEvent) => {
        e.preventDefault();

        const { isActive, requirePasswordChange, permissions, ...stringFields } = formData;
        const errors = validateUserForm(stringFields as Record<string, string>, !!editingUser);
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        setFormErrors({});

        try {
            if (editingUser) {
                const payload: any = {
                    name: formData.name,
                    email: formData.email,
                    role: formData.role,
                    department: formData.department || undefined,
                    ddi: formData.ddi || undefined,
                    phone: formData.phone || undefined,
                    isActive: formData.isActive,
                };
                if (formData.password) payload.password = formData.password;

                const updatedUser = await usersService.update(editingUser.id, payload);

                // Só DEV/ADMIN editam permissão individual, e só manda as chaves que
                // de fato foram clicadas — ver touchedPermissions.
                if (currentUser.role === 'dev' || currentUser.role === 'admin') {
                    const changed = Object.fromEntries(
                        Object.entries(permissions).filter(([key]) => touchedPermissions.has(key)),
                    );
                    if (Object.keys(changed).length > 0) {
                        await usersService.updatePermissions(editingUser.id, changed);
                    }
                }

                // Editando a própria conta (ex.: voltando de "gestor" pra "dev" após
                // testar outro perfil) — sem isso currentUser.role fica preso ao valor
                // lido no carregamento da página, e telas guardadas por papel (como as
                // permissões abaixo) continuam se comportando como se nada tivesse mudado.
                if (editingUser.id === currentUser.id) {
                    onSelfUpdate?.(updatedUser);
                }

                auditService.create({
                    action: 'Editar',
                    module: 'usuários',
                    entityId: editingUser.id,
                    details: `Editado usuário: ${formData.name}`,
                });
            } else {
                const createdPassword = formData.password;
                const newUser = await usersService.create({
                    name: formData.name,
                    email: formData.email,
                    password: createdPassword,
                    role: formData.role,
                    department: formData.department || undefined,
                    ddi: formData.ddi || undefined,
                    phone: formData.phone || undefined,
                });
                auditService.create({
                    action: 'Criar',
                    module: 'usuários',
                    entityId: newUser.id,
                    details: `Criado novo usuário: ${newUser.name}`,
                });
                fetchUsers(search || undefined);
                setRevealedPassword(createdPassword);
                toast.success(`Usuário ${formData.name} criado`);
                return;
            }

            fetchUsers(search || undefined);
            toast.success(`Usuário ${formData.name} atualizado`);
        } catch (err: any) {
            const msg = err?.message || 'Erro ao salvar usuário. Verifique os dados e tente novamente.';
            try { toast.error(JSON.parse(msg).message ?? msg); } catch { toast.error(msg); }
            return;
        }

        setShowModal(false);
    };

    const total = users.length;
    const totalPages = Math.ceil(total / itemsPerPage) || 1;
    const startIndex = (currentPage - 1) * itemsPerPage;
    const currentItems = users.slice(startIndex, startIndex + itemsPerPage);

    // Só DEV, e só editando um usuário já existente (um usuário novo ainda não
    // tem id pra atrelar uma exceção individual — ver PUT /users/:id/permissions).
    const canEditPermissions = (currentUser.role === 'dev' || currentUser.role === 'admin') && !!editingUser;

    return (
        <div className="p-8 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-gray-900 text-[24px] font-semibold mb-2">Usuários</h1>
                    <p className="text-gray-600">Gestão de equipe e permissões</p>
                </div>

                {canCreateInModule(currentUser.role, 'users') && (
                    <Button variant="primary" size="md" icon={Plus} onClick={handleCreate}>
                        Novo Usuário
                    </Button>
                )}
            </div>

            {/* Search */}
            <div className="mb-4 relative max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                    type="text"
                    placeholder="Buscar por nome, e-mail ou time..."
                    value={search}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
                />
            </div>

            {/* Pagination Info and Controls */}
            <div className="mb-4 flex items-center justify-between">
                <p className="text-gray-600">
                    Exibindo <span className="font-semibold text-gray-900">{currentItems.length}</span> de <span className="font-semibold text-gray-900">{total}</span> resultado(s)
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
                                let pageNum: number;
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
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Criado em</th>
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
                                <td className="px-6 py-4">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${user.status === 'INACTIVE' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                        {user.status === 'INACTIVE' ? 'Inativo' : 'Ativo'}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-gray-500 text-sm">
                                    {user.createdAt ? new Date(user.createdAt).toLocaleDateString('pt-BR') : '-'}
                                </td>
                                <td className="px-6 py-4">
                                    {/* Mesmo sem manage_users, a própria conta continua editável na
                                        UI — o back-end é quem decide se a troca de papel vale (só
                                        segue se for TEI no TradeSpot); aqui só destravamos o botão. */}
                                    {(canEditInModule(currentUser.role, 'users') || user.id === currentUser.id) && (
                                        <button
                                            onClick={() => handleEdit(user)}
                                            className="px-3 py-2 text-[#0066ff] hover:bg-blue-50 rounded-lg uppercase text-sm transition-colors"
                                        >
                                            Editar
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) { setShowModal(false); setRevealedPassword(null); } }}>
                    <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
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
                                        onChange={(e) => { setFormData({ ...formData, name: e.target.value }); setFormErrors(p => ({ ...p, name: undefined })); }}
                                        required
                                        error={formErrors.name}
                                    />
                                    <FloatingLabelInput
                                        label="E-mail"
                                        type="email"
                                        value={formData.email}
                                        onChange={(e) => { setFormData({ ...formData, email: e.target.value }); setFormErrors(p => ({ ...p, email: undefined })); }}
                                        required
                                        error={formErrors.email}
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <FloatingLabelInput
                                        label="Time"
                                        type="text"
                                        value={formData.department}
                                        onChange={(e) => { setFormData({ ...formData, department: e.target.value }); setFormErrors(p => ({ ...p, department: undefined })); }}
                                        required
                                        placeholder="Ex: Cobrança, Vendas, Atendimento"
                                        error={formErrors.department}
                                    />
                                    <FloatingLabelSelect
                                        label="Função"
                                        value={formData.role}
                                        onChange={(e) => {
                                            const role = e.target.value as UserRole;
                                            // Troca de Função reseta os checkboxes pro padrão desse papel —
                                            // uma exceção configurada pro papel antigo não faz sentido
                                            // continuar aplicada depois de mudar o papel do usuário.
                                            setFormData({ ...formData, role, permissions: { ...DEFAULT_PERMISSIONS[role] } });
                                            setTouchedPermissions(new Set());
                                            setFormErrors(p => ({ ...p, role: undefined }));
                                        }}
                                        required
                                        error={formErrors.role}
                                    >
                                        <option value="operador">Operador</option>
                                        <option value="gestor">Gestor</option>
                                        <option value="admin">Administrador</option>
                                        <option value="dev">Dev</option>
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
                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/[^0-9\s\-()+]/g, '').slice(0, 15) })}
                                            placeholder="(11) 99999-9999"
                                        />
                                    </div>
                                </div>

                                {/* Permissions section */}
                                <div className="border border-gray-200 rounded-lg p-4">
                                    <div className="flex items-center gap-2 mb-3">
                                        <Shield className="w-4 h-4 text-gray-500" />
                                        <span className="text-sm font-medium text-gray-700">Permissões do Perfil</span>
                                        <span className="text-xs text-gray-400">
                                            {canEditPermissions
                                                ? '(exceção individual — sobrescreve o padrão do perfil)'
                                                : '(definidas pelo perfil selecionado)'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        {Object.entries(PERMISSION_LABELS).map(([key, label]) => {
                                            // formData.permissions começa (e é resetada a cada troca de
                                            // Função) igual ao padrão do papel — só passa a divergir se o
                                            // DEV mexer manualmente num checkbox específico.
                                            const checked = formData.permissions[key] ?? DEFAULT_PERMISSIONS[formData.role]?.[key] ?? false;
                                            return (
                                                <label
                                                    key={key}
                                                    className={`flex items-center gap-2 text-sm text-gray-600 ${canEditPermissions ? 'cursor-pointer' : 'cursor-default'}`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        readOnly={!canEditPermissions}
                                                        onChange={canEditPermissions ? (e) => {
                                                            setFormData(p => ({ ...p, permissions: { ...p.permissions, [key]: e.target.checked } }));
                                                            setTouchedPermissions(prev => new Set(prev).add(key));
                                                        } : undefined}
                                                        className={`rounded text-[#0066ff] ${canEditPermissions ? '' : 'cursor-default'}`}
                                                    />
                                                    {label}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Status section */}
                                <div className="border border-gray-200 rounded-lg p-4 space-y-3">
                                    <span className="text-sm font-medium text-gray-700">Status</span>
                                    <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={formData.isActive}
                                            onChange={(e) => setFormData(p => ({ ...p, isActive: e.target.checked }))}
                                            className="rounded text-[#0066ff]"
                                        />
                                        Usuário Ativo
                                    </label>
                                    {!editingUser && (
                                        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={formData.requirePasswordChange}
                                                onChange={(e) => setFormData(p => ({ ...p, requirePasswordChange: e.target.checked }))}
                                                className="rounded text-[#0066ff]"
                                            />
                                            Exigir mudança de senha no primeiro login
                                        </label>
                                    )}
                                    {editingUser && (
                                        <div className="grid grid-cols-2 gap-4 pt-1">
                                            <div>
                                                <p className="text-xs text-gray-400">Data de Criação</p>
                                                <p className="text-sm text-gray-700">{editingUser.createdAt ? new Date(editingUser.createdAt).toLocaleString('pt-BR') : '-'}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs text-gray-400">Última Atualização</p>
                                                <p className="text-sm text-gray-700">{editingUser.updatedAt ? new Date(editingUser.updatedAt).toLocaleString('pt-BR') : '-'}</p>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {!editingUser ? (
                                    <div>
                                        <label className="block text-xs text-gray-500 mb-1">
                                            {revealedPassword ? 'Usuário criado! Senha temporária:' : 'Senha temporária (gerada automaticamente)'}
                                        </label>
                                        <div className="flex items-center gap-2 px-4 py-3 border-2 border-green-300 bg-green-50 rounded-md">
                                            <span className="flex-1 font-mono text-sm text-gray-900 tracking-wider">{revealedPassword ?? formData.password}</span>
                                            <button type="button" onClick={() => handleCopyPassword(revealedPassword ?? formData.password)} className="p-1 text-gray-500 hover:text-green-600 transition-colors" title="Copiar senha">
                                                {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                            </button>
                                            {!revealedPassword && (
                                                <button type="button" onClick={() => setFormData(p => ({ ...p, password: generateTempPassword() }))} className="p-1 text-gray-500 hover:text-blue-600 transition-colors" title="Gerar nova senha">
                                                    <RefreshCw className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                        <p className="text-xs text-amber-600 mt-1">
                                            {revealedPassword
                                                ? 'Copie esta senha agora — ela não será exibida novamente após fechar.'
                                                : 'Copie esta senha antes de salvar — ela não será exibida novamente após fechar.'}
                                        </p>
                                        {formErrors.password && <p className="text-xs text-red-500 mt-1">{formErrors.password}</p>}
                                    </div>
                                ) : (
                                    <div>
                                        {revealedPassword ? (
                                            <div>
                                                <label className="block text-xs text-gray-500 mb-1">Nova senha temporária</label>
                                                <div className="flex items-center gap-2 px-4 py-3 border-2 border-green-300 bg-green-50 rounded-md">
                                                    <span className="flex-1 font-mono text-sm text-gray-900 tracking-wider">{revealedPassword}</span>
                                                    <button type="button" onClick={() => handleCopyPassword(revealedPassword)} className="p-1 text-gray-500 hover:text-green-600 transition-colors" title="Copiar senha">
                                                        {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                                <p className="text-xs text-amber-600 mt-1">Copie esta senha agora — ela não será exibida novamente.</p>
                                            </div>
                                        ) : canEditPermissions ? (
                                            <Button type="button" variant="outline" icon={RefreshCw} onClick={handleResetPassword} disabled={isResettingPassword}>
                                                {isResettingPassword ? 'Resetando...' : 'Resetar Senha'}
                                            </Button>
                                        ) : null}
                                    </div>
                                )}

                                <div className="flex gap-3 justify-end pt-4 border-t">
                                    <Button type="button" variant="outline" icon={X} onClick={() => { setShowModal(false); setRevealedPassword(null); }}>
                                        {revealedPassword ? 'Fechar' : 'Cancelar'}
                                    </Button>
                                    {(!revealedPassword || !!editingUser) && (
                                        <Button type="submit" variant="primary" icon={Plus}>
                                            {editingUser ? 'Salvar' : 'Criar'}
                                        </Button>
                                    )}
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
