// Utilitários de mock/desenvolvimento — NÃO importar em código de produção.
// Usado apenas em testes unitários, Storybook ou scripts de seed do banco.
//
// Antes: dependia de getUsers() do cache em memória (storage.ts).
// Agora: recebe o array de usuários como parâmetro para ser agnóstico à camada de dados.

import { User } from '@/types';

export const getManagers = (users: User[]) =>
    users.filter(u => u.role === 'admin' || u.role === 'gestor');

export const getManagerName = (users: User[], id: string): string =>
    users.find(u => u.id === id)?.name ?? 'Desconhecido';
