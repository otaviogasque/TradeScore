import { PipedriveRenegotiationService } from './pipedrive-renegotiation.service';

const NEG_ID = 'neg-1';

// Negociação criada em 10/12/2026 12:00 UTC.
function makePrisma(email: string | null = ' Aluno@Exemplo.com ') {
  return {
    negotiation: {
      findUnique: jest.fn().mockResolvedValue({
        createdAt: new Date('2026-12-10T12:00:00Z'),
        customer: { email },
      }),
    },
  } as any;
}

// Responde por rota; guarda cada chamada (método, caminho, corpo).
function mockPipedrive(routes: { deals?: any[]; notes?: any[]; failOn?: string }) {
  const calls: { method: string; path: string; body?: any }[] = [];
  const fetchMock = jest.fn(async (url: string, init: any) => {
    const path = url.replace('https://api.pipedrive.com', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path, body: init?.body ? JSON.parse(init.body) : undefined });
    if (routes.failOn && path.startsWith(routes.failOn)) return { ok: false, status: 500, json: async () => ({}) };
    let data: any = {};
    if (path.startsWith('/v1/persons/search')) data = { data: { items: [{ item: { id: 7 } }] } };
    else if (path.startsWith('/api/v2/deals?')) data = { data: routes.deals ?? [] };
    else if (method === 'GET' && path.startsWith('/v1/notes')) data = { data: routes.notes ?? null };
    else data = { success: true };
    return { ok: true, status: 200, json: async () => data };
  });
  (global as any).fetch = fetchMock;
  return { calls, fetchMock };
}

describe('PipedriveRenegotiationService', () => {
  const originalFetch = (global as any).fetch;
  beforeEach(() => {
    process.env.PIPEDRIVE_API_TOKEN = 'tok';
  });
  afterEach(() => {
    delete process.env.PIPEDRIVE_API_TOKEN;
    (global as any).fetch = originalFetch;
  });

  it('sem PIPEDRIVE_API_TOKEN não chama o Pipedrive', async () => {
    delete process.env.PIPEDRIVE_API_TOKEN;
    const { fetchMock } = mockPipedrive({});
    const prisma = makePrisma();
    await new PipedriveRenegotiationService(prisma).onFirstPayment(NEG_ID);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.negotiation.findUnique).not.toHaveBeenCalled();
  });

  it('move o deal mais recente para Suporte Ok do funil e anota, com o token no header', async () => {
    const { calls, fetchMock } = mockPipedrive({
      deals: [
        { id: 1, pipeline_id: 103, stage_id: 851, add_time: '2025-03-13T02:07:38Z' },
        { id: 2, pipeline_id: 90, stage_id: 798, add_time: '2026-03-24T02:25:06Z' },
        { id: 3, pipeline_id: 999, stage_id: 1, add_time: '2026-12-01T00:00:00Z' }, // funil fora do mapa
      ],
    });
    await new PipedriveRenegotiationService(makePrisma()).onFirstPayment(NEG_ID);

    expect(calls[0].path).toContain('term=aluno%40exemplo.com');
    expect(fetchMock.mock.calls[0][1].headers['x-api-token']).toBe('tok');
    expect(calls.every((c) => !c.path.includes('tok'))).toBe(true);
    expect(calls).toContainEqual({ method: 'PATCH', path: '/api/v2/deals/2', body: { stage_id: 738 } });
    const note = calls.find((c) => c.method === 'POST');
    expect(note?.body.deal_id).toBe(2);
    // Sem valores nem id da negociação.
    expect(note?.body.content).toMatch(/^\[TradeScore\] Renegociado, primeira parcela paga em \d{2}\/\d{2}\/\d{4}\.$/);
  });

  it('deal já em Suporte Ok: só anota, não move', async () => {
    const { calls } = mockPipedrive({ deals: [{ id: 2, pipeline_id: 90, stage_id: 738, add_time: 'x' }] });
    await new PipedriveRenegotiationService(makePrisma()).onFirstPayment(NEG_ID);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
    expect(calls.some((c) => c.method === 'POST')).toBe(true);
  });

  it('nota nossa criada depois do início da negociação: não move nem anota de novo', async () => {
    const { calls } = mockPipedrive({
      deals: [{ id: 2, pipeline_id: 90, stage_id: 798, add_time: 'x' }],
      notes: [{ content: '[TradeScore] Renegociado, primeira parcela paga em 11/12/2026.', add_time: '2026-12-11 09:00:00' }],
    });
    await new PipedriveRenegotiationService(makePrisma()).onFirstPayment(NEG_ID);
    expect(calls.some((c) => c.method !== 'GET')).toBe(false);
  });

  it('nota de uma renegociação ANTERIOR não impede a nova', async () => {
    const { calls } = mockPipedrive({
      deals: [{ id: 2, pipeline_id: 90, stage_id: 798, add_time: 'x' }],
      notes: [
        { content: '[TradeScore] Renegociado, primeira parcela paga em 01/03/2026.', add_time: '2026-03-01 10:00:00' },
        { content: 'nota manual do comercial', add_time: '2026-12-11 09:00:00' },
      ],
    });
    await new PipedriveRenegotiationService(makePrisma()).onFirstPayment(NEG_ID);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(true);
    expect(calls.some((c) => c.method === 'POST')).toBe(true);
  });

  it('sem e-mail ou sem deal nos funis mapeados: não escreve nada', async () => {
    const semEmail = mockPipedrive({});
    await new PipedriveRenegotiationService(makePrisma(null)).onFirstPayment(NEG_ID);
    expect(semEmail.fetchMock).not.toHaveBeenCalled();

    const semDeal = mockPipedrive({ deals: [{ id: 3, pipeline_id: 999, stage_id: 1, add_time: 'x' }] });
    await new PipedriveRenegotiationService(makePrisma()).onFirstPayment(NEG_ID);
    expect(semDeal.calls.some((c) => c.method !== 'GET')).toBe(false);
  });

  it('erro do Pipedrive não propaga (best-effort)', async () => {
    const { calls } = mockPipedrive({ deals: [{ id: 2, pipeline_id: 90, stage_id: 798, add_time: 'x' }], failOn: '/api/v2/deals/2' });
    await expect(
      new PipedriveRenegotiationService(makePrisma()).onFirstPayment(NEG_ID),
    ).resolves.toBeUndefined();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});
