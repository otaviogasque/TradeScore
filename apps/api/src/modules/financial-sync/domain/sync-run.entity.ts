export const SYNC_RUN_TYPE_FROM_PRISMA: Record<string, string> = {
  INITIAL_LOAD: 'carga_inicial',
  DAILY_INCREMENTAL: 'incremental_diario',
  PRE_GO_LIVE_UPDATE: 'atualizacao_pre_go_live',
};

export const SYNC_RUN_STATUS_FROM_PRISMA: Record<string, string> = {
  RUNNING: 'executando',
  COMPLETED: 'concluido',
  FAILED: 'falhou',
};

export function toSyncRunResponse(run: any) {
  return {
    ...run,
    type: SYNC_RUN_TYPE_FROM_PRISMA[run.type] ?? run.type,
    status: SYNC_RUN_STATUS_FROM_PRISMA[run.status] ?? run.status,
    triggeredByName: run.triggeredBy?.name ?? null,
  };
}
