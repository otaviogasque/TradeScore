export function toAuditResponse(log: any) {
  return {
    ...log,
    userName: log.user?.name ?? null,
    user: undefined,
  };
}
