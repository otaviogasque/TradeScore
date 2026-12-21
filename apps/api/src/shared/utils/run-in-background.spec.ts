const waitUntil = jest.fn();
jest.mock('@vercel/functions', () => ({ waitUntil: (p: Promise<unknown>) => waitUntil(p) }));

import { runInBackground } from './run-in-background';

describe('runInBackground', () => {
  it('entrega a tarefa ao waitUntil da Vercel, sem nunca rejeitar', async () => {
    runInBackground(Promise.reject(new Error('falhou')));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
  });
});
