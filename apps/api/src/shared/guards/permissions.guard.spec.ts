import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';

function makeContext(user: any): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  it('deixa passar quando a rota não exige nenhuma permissão específica', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(undefined) } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(guard.canActivate(makeContext({ role: 'OPERATOR' }))).toBe(true);
  });

  it('permite quando o papel do usuário tem a permissão por padrão', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue('create_negotiation') } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(guard.canActivate(makeContext({ role: 'OPERATOR' }))).toBe(true);
  });

  it('bloqueia quando o papel não tem a permissão e não há override', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue('manage_users') } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(() => guard.canActivate(makeContext({ role: 'OPERATOR' }))).toThrow(ForbiddenException);
  });

  it('override individual libera uma permissão que o papel normalmente nega', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue('manage_users') } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const user = { role: 'OPERATOR', customPermissions: { manage_users: true } };
    expect(guard.canActivate(makeContext(user))).toBe(true);
  });

  it('override individual bloqueia uma permissão que o papel normalmente concede', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue('create_negotiation') } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const user = { role: 'ADMIN', customPermissions: { create_negotiation: false } };
    expect(() => guard.canActivate(makeContext(user))).toThrow(ForbiddenException);
  });

  it('bloqueia quando não há usuário na requisição', () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue('create_negotiation') } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(() => guard.canActivate(makeContext(undefined))).toThrow(ForbiddenException);
  });
});
