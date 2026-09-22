'use client';

import { useState, useEffect, useRef } from 'react';
import { User, UserRole } from '@/features/users/types/user.types';
import { usersService } from '@/features/users/services/users.service';
import { auditService } from '@/features/audit/services/audit.service';
import { validateUserForm, UserFormErrors } from '@/features/users/schemas/user-schema';
import { toast } from 'sonner';
import { canEditInModule } from '@/lib/utils/permissions';
import { getRoleLabel } from '@/lib/utils/formatters';
import { X, ChevronLeft, ChevronRight, Shield, Search } from 'lucide-react';
import { FloatingLabelInput, FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageShell, PageBar, TableFrame, TableColumn } from '@/components/layout/PageShell';

// Larguras explícitas: o TableFrame usa table-fixed nas duas tabelas para elas
// alinharem. "E-mail" fica sem width e absorve a sobra.
const USER_COLUMNS: TableColumn[] = [
    { label: 'Nome', width: '200px' },
    { label: 'E-mail' },
    { label: 'Time', width: '130px' },
    { label: 'Função', width: '130px' },
    { label: 'Status', width: '145px' },
    { label: 'Criado em', width: '120px' },
    { label: 'Ações', width: '100px', className: 'text-right' },
];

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
    admin: { create_negotiation: true, generate_links: true, mark_adimplente: true, delete_negotiation: true, view_users: true, view_reports: true },
    dev: { create_negotiation: true, generate_links: true, mark_adimplente: true, delete_negotiation: true, view_users: true, view_reports: true },
    gestor: { create_negotiation: true, generate_links: true, mark_adimplente: true, delete_negotiation: false, view_users: true, view_reports: true },
    operador: { create_negotiation: true, generate_links: true, mark_adimplente: false, delete_negotiation: false, view_users: false, view_reports: false },
};

const PERMISSION_LABELS: Record<string, string> = {
    create_negotiation: 'Criar Negociação',
    generate_links: 'Gerar Links de Pagamento',
    mark_adimplente: 'Marcar como Adimplente',
    delete_negotiation: 'Excluir Negociação',
    // Renomeado: essa chave só controla se a pessoa VÊ a lista de usuários —
    // editar (papel, dados, permissões) é exclusivo de DEV/ADMIN por regra de
    // negócio, não mais algo que essa exceção individual possa conceder.
    view_users: 'Visualizar Usuários',
    view_reports: 'Visualizar Relatórios',
};

// Filtro dos times que usam o sistema: T&D, Cobrança e quem administra.
//
// Ele é LIGADO por padrão, mas aparece na tela e dá para desligar — e isso é o
// ponto. A versão anterior filtrava em silêncio e escondeu 4 pessoas, entre elas
// três DEVs e um gerente; ninguém percebeu por semanas justamente porque quem
// sumiu era quem notaria. Um filtro que não se anuncia vira um bug invisível.
//
// Duas escolhas de robustez, as duas aprendidas errando:
//
// 1. Aceita 'tei' E 't&d'. O RH renomeou o setor, e a troca da fonte de verdade
//    ainda não rodou em produção — hoje os 9 devs estão como 'TEI' e depois
//    virarão 'T&D'. Casar só com um dos dois esconde o time inteiro.
//
// 2. ADMIN e DEV passam pelo PAPEL, não pelo setor. O CEO está em 'Diretoria',
//    o CFO e o Gerente Financeiro em 'Financeiro' — nenhum casaria por setor.
//    Quem administra o sistema nunca pode sumir da tela de usuários.
const normalizeDept = (d?: string) =>
    (d ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const SETORES_DO_SISTEMA = ['t&d', 'tei', 'cobranca'];
const PAPEIS_SEMPRE_VISIVEIS = ['admin', 'dev'];

const ehDoSistema = (u: User) =>
    PAPEIS_SEMPRE_VISIVEIS.includes(String(u.role).toLowerCase()) ||
    SETORES_DO_SISTEMA.includes(normalizeDept(u.department));

export function Users({ currentUser, onSelfUpdate }: UsersProps) {
    const [users, setUsersState] = useState<User[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [search, setSearch] = useState('');
    const [somenteDoSistema, setSomenteDoSistema] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const fetchUsers = (q?: string) => {
        // listAll pagina até o fim: pedir limit alto não funciona, a API corta
        // em 100 sem avisar. Ver o comentário em users.service.ts.
        usersService.listAll(q)
            .then((all: User[]) => {
                setUsersState([...all].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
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
        role: 'operador' as UserRole,
        department: '',
        // Só dígitos, como no cadastro de inadimplente. Valores antigos gravados
        // com "+" são normalizados ao abrir a edição (ver handleEdit).
        ddi: '55',
        phone: '',
        isActive: true,
        permissions: {} as Record<string, boolean>,
        // string vazia = sem override (usa o percentual padrão do sistema).
        // Só DEV/ADMIN editam — ver canEditPermissions.
        commissionRate: '',
    });
    // Só as chaves que o DEV de fato clicou aqui viram exceção salva — nunca
    // um diff contra o snapshot de abertura, porque trocar a Função já reseta
    // formData.permissions inteiro pro padrão do novo papel (ver o onChange de
    // "Função" abaixo), e isso sozinho não deve gerar override nenhum. Resetado
    // ao abrir o modal e a cada troca de Função.
    const [touchedPermissions, setTouchedPermissions] = useState<Set<string>>(new Set());
    const [formErrors, setFormErrors] = useState<UserFormErrors>({});

    const handleEdit = (user: User) => {
        setEditingUser(user);
        setFormData({
            name: user.name,
            email: user.email,
            role: user.role,
            department: user.department || '',
            ddi: (user.ddi || '55').replace(/\D/g, '').slice(0, 3),
            phone: user.phone || '',
            isActive: user.status !== 'INACTIVE',
            permissions: { ...(user.effectivePermissions ?? {}) },
            commissionRate: user.commissionRate != null ? String(user.commissionRate) : '',
        });
        setTouchedPermissions(new Set());
        setFormErrors({});
        setShowModal(true);
    };

    const handleSubmit = async (e: React.SyntheticEvent) => {
        e.preventDefault();
        if (!editingUser) return;

        const { isActive, permissions, commissionRate, ...stringFields } = formData;
        const errors = validateUserForm(stringFields as Record<string, string>);
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        setFormErrors({});

        try {
            const payload: any = {
                name: formData.name,
                email: formData.email,
                role: formData.role,
                department: formData.department || undefined,
                ddi: formData.ddi || undefined,
                phone: formData.phone || undefined,
                isActive: formData.isActive,
            };

            // Só DEV/ADMIN editam a taxa individual — outros perfis nem veem o
            // campo (ver seção "Comissão" abaixo), então nunca mandam essa chave.
            if (canEditPermissions) {
                payload.commissionRate = commissionRate.trim() === '' ? null : Number(commissionRate);
            }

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

            fetchUsers(search || undefined);
            toast.success(`Usuário ${formData.name} atualizado`);
        } catch (err: any) {
            const msg = err?.message || 'Erro ao salvar usuário. Verifique os dados e tente novamente.';
            try { toast.error(JSON.parse(msg).message ?? msg); } catch { toast.error(msg); }
            return;
        }

        setShowModal(false);
    };

    // `users` guarda a lista COMPLETA; o filtro é aplicado na exibição. Assim a
    // contagem de ocultos é sempre verdadeira, e desligar o filtro não precisa
    // de nova requisição.
    const visiveis = somenteDoSistema ? users.filter(ehDoSistema) : users;
    const ocultos = users.length - visiveis.length;

    const total = visiveis.length;
    const totalPages = Math.ceil(total / itemsPerPage) || 1;
    const startIndex = (currentPage - 1) * itemsPerPage;
    const currentItems = visiveis.slice(startIndex, startIndex + itemsPerPage);

    // Contas só nascem no primeiro login via Google/SAML — aqui só se edita
    // papel/dados/permissões de quem já existe. Só DEV/ADMIN editam a
    // exceção individual de permissões.
    const canEditPermissions = currentUser.role === 'dev' || currentUser.role === 'admin';

    return (
        <PageShell className="p-8">
            {/* Header */}
            <PageBar className="mb-6">
                <h1 className="text-black text-heading-xl mb-2">Usuários</h1>
                <p className="text-text-secondary">Gestão de equipe e permissões</p>
            </PageBar>

            {/* Busca, contagem e paginação entram como `toolbar` do TableFrame, ou
                seja, DENTRO do card da tabela. Antes eram dois blocos separados acima
                dela e, com a tela de altura travada, cada um roubava altura da lista.
                Esta tela não tem filtros avançados, então não precisa de modal. */}
            <TableFrame
                columns={USER_COLUMNS}
                minWidth="1030px"
                toolbar={<>
                    <div className="p-4 relative max-w-sm">
                        <Search className="absolute left-7 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Buscar por nome, e-mail ou time..."
                            value={search}
                            onChange={(e) => handleSearchChange(e.target.value)}
                            className="w-full pl-9 pr-4 py-2 border-2 border-light-400 rounded-sm bg-white text-body-md text-text-primary placeholder-text-secondary focus:outline-none focus:border-[#0066ff] transition-colors"
                        />
                    </div>

                    <div className="flex items-center justify-between border-t border-light-400 px-4 py-3">
                <p className="text-text-secondary">
                    Exibindo <span className="text-body-md-semi text-text-primary">{currentItems.length}</span> de <span className="text-body-md-semi text-text-primary">{total}</span> resultado(s)
                    {/* Dizer quantos estão escondidos é o que impede este filtro
                        de virar de novo "sumi da lista e ninguém viu". */}
                    {somenteDoSistema && ocultos > 0 && (
                        <span className="text-text-secondary"> — {ocultos} fora de T&amp;D, Cobrança e administração</span>
                    )}
                </p>

                <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={somenteDoSistema}
                            onChange={(e) => { setSomenteDoSistema(e.target.checked); setCurrentPage(1); }}
                            className="w-4 h-4 accent-[#0066ff] cursor-pointer"
                        />
                        <span className="text-text-secondary text-body-md">Somente times do sistema</span>
                    </label>

                    <div className="flex items-center gap-2">
                        <label className="text-text-secondary text-body-md">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => {
                                setItemsPerPage(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            className="px-3 py-1.5 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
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
                                className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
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
                                        className={`px-4 py-2 border-2 rounded-sm ${currentPage === pageNum
                                                ? 'bg-black text-white border-black'
                                                : 'border-light-400 hover:bg-light-200 text-text-primary'
                                            }`}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}

                            <button
                                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                    </div>
                    </div>
                </>}
            >
                    <tbody className="divide-y divide-light-400">
                        {currentItems.map(user => (
                            <tr key={user.id} className="hover:bg-light-200">
                                <td className="px-6 py-4 text-text-primary">{user.name}</td>
                                <td className="px-6 py-4 text-text-primary truncate" title={user.email}>{user.email}</td>
                                <td className="px-6 py-4 text-text-primary">{user.department || '-'}</td>
                                <td className="px-6 py-4 text-text-primary">{getRoleLabel(user.role)}</td>
                                <td className="px-6 py-4">
                                    <Badge variant={user.status === 'INACTIVE' ? 'danger' : 'success'}>
                                        {user.status === 'INACTIVE' ? 'Inativo' : 'Ativo'}
                                    </Badge>
                                </td>
                                <td className="px-6 py-4 text-text-secondary text-body-md">
                                    {user.createdAt ? new Date(user.createdAt).toLocaleDateString('pt-BR') : '-'}
                                </td>
                                <td className="px-6 py-4">
                                    {/* Mesmo sem view_users, a própria conta continua editável na
                                        UI — o back-end é quem decide se a troca de papel vale (só
                                        segue se for TEI no TradeSpot); aqui só destravamos o botão. */}
                                    {(canEditInModule(currentUser.role, 'users') || user.id === currentUser.id) && (
                                        <button
                                            onClick={() => handleEdit(user)}
                                            className="px-3 py-2 text-brand hover:bg-brand/10 rounded-sm uppercase text-body-md transition-colors"
                                        >
                                            Editar
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
            </TableFrame>

            {/* Edit Modal */}
            {showModal && editingUser && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowModal(false); }}>
                    <div className="bg-white rounded-sm shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-8">
                            <h2 className="text-text-primary mb-6">Editar Usuário</h2>

                            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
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
                                    {/* Campo livre, só dígitos — era um select com cinco países
                                        fixos (+55, +1, +351, +54, +56) num sistema que atende 194.
                                        Quem estivesse fora dessa lista não tinha opção nenhuma.
                                        Mesmo tratamento do DDI no cadastro de inadimplente
                                        (ver CustomerFormModal: replace(/\D/g,'') e 3 dígitos). */}
                                    <FloatingLabelInput
                                        label="DDI"
                                        type="text"
                                        value={formData.ddi}
                                        onChange={(e) => setFormData({ ...formData, ddi: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                                        placeholder="55"
                                    />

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
                                <div className="border border-light-400 rounded-sm p-4">
                                    <div className="flex items-center gap-2 mb-3">
                                        <Shield className="w-4 h-4 text-text-secondary" />
                                        <span className="text-body-md text-text-primary">Permissões do Perfil</span>
                                        <span className="text-caption text-text-secondary">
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
                                                    className={`flex items-center gap-2 text-body-md text-text-secondary ${canEditPermissions ? 'cursor-pointer' : 'cursor-default'}`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        readOnly={!canEditPermissions}
                                                        onChange={canEditPermissions ? (e) => {
                                                            setFormData(p => ({ ...p, permissions: { ...p.permissions, [key]: e.target.checked } }));
                                                            setTouchedPermissions(prev => new Set(prev).add(key));
                                                        } : undefined}
                                                        className={`rounded-sm text-brand ${canEditPermissions ? '' : 'cursor-default'}`}
                                                    />
                                                    {label}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Commission rate section — só DEV/ADMIN, mesma checagem do backend */}
                                {canEditPermissions && (
                                    <div className="border border-light-400 rounded-sm p-4">
                                        <FloatingLabelInput
                                            label="Taxa de comissão individual (%)"
                                            type="number"
                                            min="0"
                                            max="100"
                                            step="0.01"
                                            value={formData.commissionRate}
                                            onChange={(e) => setFormData({ ...formData, commissionRate: e.target.value })}
                                            placeholder="Vazio = usa o percentual padrão do sistema"
                                        />
                                    </div>
                                )}

                                {/* Status section */}
                                <div className="border border-light-400 rounded-sm p-4 space-y-3">
                                    <span className="text-body-md text-text-primary">Status</span>
                                    <label className="flex items-center gap-2 text-body-md text-text-primary cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={formData.isActive}
                                            onChange={(e) => setFormData(p => ({ ...p, isActive: e.target.checked }))}
                                            className="rounded-xs text-brand"
                                        />
                                        Usuário Ativo
                                    </label>
                                    <div className="grid grid-cols-2 gap-4 pt-1">
                                        <div>
                                            <p className="text-caption text-text-secondary">Data de Criação</p>
                                            <p className="text-body-md text-text-primary">{editingUser.createdAt ? new Date(editingUser.createdAt).toLocaleString('pt-BR') : '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-caption text-text-secondary">Última Atualização</p>
                                            <p className="text-body-md text-text-primary">{editingUser.updatedAt ? new Date(editingUser.updatedAt).toLocaleString('pt-BR') : '-'}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3 justify-end pt-4 border-t">
                                    <Button type="button" variant="outline" icon={X} onClick={() => setShowModal(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="primary">
                                        Salvar
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </PageShell>
    );
}
