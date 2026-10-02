import { NotFoundException } from '@nestjs/common';
import { FinancialTitlesController } from './financial-titles.controller';

/**
 * Operador só lê dívida de cliente que enxerga na lista (próprios, em negociação
 * com ele, carteira livre). Antes, as três leituras abaixo devolviam as dívidas
 * de cliente em negociação com OUTRO operador a quem tivesse o id.
 */
describe('FinancialTitlesController — escopo do operador nas leituras', () => {
  const TITULO = { id: 'tit-1', customerId: 'cst-alheio', installments: [] };
  let customers: { findByIdScoped: jest.Mock };
  let listByCustomer: { execute: jest.Mock };
  let getTitle: { execute: jest.Mock };
  let listInstallments: { execute: jest.Mock };
  let controller: FinancialTitlesController;

  const operador = { id: 'op-1', role: 'OPERATOR' };

  beforeEach(() => {
    customers = { findByIdScoped: jest.fn().mockResolvedValue(null) }; // cliente fora do escopo
    listByCustomer = { execute: jest.fn().mockResolvedValue([TITULO]) };
    getTitle = { execute: jest.fn().mockResolvedValue(TITULO) };
    listInstallments = { execute: jest.fn().mockResolvedValue([]) };
    controller = new FinancialTitlesController(
      {} as any,
      getTitle as any,
      listByCustomer as any,
      listInstallments as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      customers as any,
    );
  });

  describe('cliente em negociação com outro operador', () => {
    it('GET /financial-titles?customerId → 404, sem ler os títulos', async () => {
      await expect(controller.list(operador, 'cst-alheio')).rejects.toThrow(NotFoundException);
      expect(customers.findByIdScoped).toHaveBeenCalledWith('cst-alheio', 'op-1');
      expect(listByCustomer.execute).not.toHaveBeenCalled();
    });

    it('GET /financial-titles/:id → 404', async () => {
      await expect(controller.get('tit-1', operador)).rejects.toThrow(NotFoundException);
    });

    it('GET /financial-titles/:id/installments → 404, sem ler as parcelas', async () => {
      await expect(controller.listInstallments('tit-1', operador)).rejects.toThrow(NotFoundException);
      expect(listInstallments.execute).not.toHaveBeenCalled();
    });
  });

  it('cliente visível ao operador: lê normalmente', async () => {
    customers.findByIdScoped.mockResolvedValue({ id: 'cst-meu' });
    await expect(controller.list(operador, 'cst-meu')).resolves.toEqual([TITULO]);
    await expect(controller.listInstallments('tit-1', operador)).resolves.toEqual([]);
  });

  it('título sem customerId não vira consulta sem filtro', async () => {
    getTitle.execute.mockResolvedValue({ id: 'tit-x' });
    await expect(controller.get('tit-x', operador)).rejects.toThrow(NotFoundException);
    expect(customers.findByIdScoped).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'DEV', 'MANAGER'])('%s não passa pelo escopo', async (role) => {
    await expect(controller.get('tit-1', { id: 'u', role })).resolves.toEqual(TITULO);
    expect(customers.findByIdScoped).not.toHaveBeenCalled();
  });
});
