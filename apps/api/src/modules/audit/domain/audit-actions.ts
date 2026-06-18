export enum AuditAction {
  CREATE = 'Criação',
  UPDATE = 'Atualização',
  DELETE = 'Exclusão',
  LOGIN = 'Login',
  LOGOUT = 'Logout',
  FAILURE = 'Falha',
}

export enum AuditModule {
  USERS = 'usuários',
  DEBTORS = 'devedores',
  NEGOTIATIONS = 'negociações',
  PAYMENTS = 'pagamentos',
  RECEIPTS = 'comprovantes',
  REPORTS = 'relatórios',
  NOTIFICATIONS = 'notificações',
  SETTINGS = 'configurações',
  AUTH = 'autenticação',
}
