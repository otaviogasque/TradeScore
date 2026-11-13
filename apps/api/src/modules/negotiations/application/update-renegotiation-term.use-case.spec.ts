import { UpdateRenegotiationTermUseCase } from './update-renegotiation-term.use-case';
import { RECEIPT_FIXTURES } from '../../receipts/domain/receipt-file-fixtures';

const RENEGOTIATION_TERM_PDF = `data:application/pdf;base64,${RECEIPT_FIXTURES.pdf().toString('base64')}`;

describe('UpdateRenegotiationTermUseCase', () => {
  const negotiation = { id: 'neg-1', status: 'AGREED', termStatus: 'PENDING', customerId: 'cust-1' };
  let repository: { findById: jest.Mock; update: jest.Mock };
  let s3: { isConfigured: jest.Mock; upload: jest.Mock };
  let events: { emitTermConfirmed: jest.Mock };
  let useCase: UpdateRenegotiationTermUseCase;

  beforeEach(() => {
    repository = {
      findById: jest.fn().mockResolvedValue(negotiation),
      update: jest.fn().mockImplementation((id, data) => Promise.resolve({ ...negotiation, ...data, id })),
    };
    s3 = { isConfigured: jest.fn().mockReturnValue(true), upload: jest.fn().mockResolvedValue(undefined) };
    events = { emitTermConfirmed: jest.fn() };
    useCase = new UpdateRenegotiationTermUseCase(repository as any, s3 as any, events as any);
  });

  it('marcar OK grava quem e quando, e avisa para liberar os boletos', async () => {
    const result = await useCase.execute('neg-1', { status: 'OK' }, 'user-1');

    expect(repository.update).toHaveBeenCalledWith('neg-1', expect.objectContaining({
      termStatus: 'OK',
      termConfirmedById: 'user-1',
      termConfirmedAt: expect.any(Date),
    }));
    expect(events.emitTermConfirmed).toHaveBeenCalledWith('neg-1');
    expect(result.termStatus).toBe('OK');
  });

  it('marcar OK de novo não dispara outra liberação', async () => {
    repository.findById.mockResolvedValue({ ...negotiation, termStatus: 'OK' });

    await useCase.execute('neg-1', { status: 'OK' }, 'user-1');

    expect(events.emitTermConfirmed).not.toHaveBeenCalled();
  });

  it('o PDF vai para o S3 e só a key fica no banco — nunca na resposta', async () => {
    const result = await useCase.execute('neg-1', { fileUrl: RENEGOTIATION_TERM_PDF, fileName: 'termo assinado.pdf' }, 'user-1');

    expect(s3.upload).toHaveBeenCalledWith(expect.any(Buffer), expect.stringMatching(/^renegotiation-terms\/neg-1\/.+-termo_assinado\.pdf$/), 'application/pdf');
    expect(repository.update).toHaveBeenCalledWith('neg-1', expect.objectContaining({
      termFileName: 'termo assinado.pdf',
      termMimeType: 'application/pdf',
      termFileUrl: expect.stringMatching(/^renegotiation-terms\//),
    }));
    expect(result).not.toHaveProperty('termFileUrl');
    expect(result.hasTermFile).toBe(true);
    expect(events.emitTermConfirmed).not.toHaveBeenCalled();
  });

  it('arquivo que não é PDF/imagem de verdade é recusado', async () => {
    await expect(
      useCase.execute('neg-1', { fileUrl: 'data:application/pdf;base64,AAAA', fileName: 'termo.pdf' }, 'user-1'),
    ).rejects.toThrow();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('negociação cancelada não recebe termo', async () => {
    repository.findById.mockResolvedValue({ ...negotiation, status: 'CANCELLED' });

    await expect(useCase.execute('neg-1', { status: 'OK' }, 'user-1')).rejects.toThrow(/cancelada/);
  });

  it('pedido vazio é recusado', async () => {
    await expect(useCase.execute('neg-1', {}, 'user-1')).rejects.toThrow();
  });

  it('voltar para PENDING limpa a confirmação', async () => {
    repository.findById.mockResolvedValue({ ...negotiation, termStatus: 'OK' });

    await useCase.execute('neg-1', { status: 'PENDING' }, 'user-1');

    expect(repository.update).toHaveBeenCalledWith('neg-1', {
      termStatus: 'PENDING',
      termConfirmedAt: null,
      termConfirmedById: null,
    });
  });
});
