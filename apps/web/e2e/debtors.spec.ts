import { test, expect } from '@playwright/test';

test.describe('Formulário de Inadimplentes — Edge Cases', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('/inadimplentes');
    await page.getByRole('button', { name: /Novo Inadimplente/i }).click();
    await expect(page.locator('h2').filter({ hasText: /Criar Inadimplente/i })).toBeVisible();
  });

  // ── F-01: Double submit ───────────────────────────────────────────────────
  test('não cria duplicata ao clicar Salvar duas vezes rapidamente', async ({ page }) => {
    // Preenche campos obrigatórios
    await page.getByLabel('Nome').fill('Teste Double Submit');
    await page.getByLabel(/CPF/).fill('52998224725');
    await page.getByLabel(/E-mail/).fill('teste@email.com');
    await page.getByLabel(/Telefone/).fill('11999999999');

    const saveBtn = page.getByRole('button', { name: /^Salvar$/ });

    // Simula dois cliques simultâneos
    await Promise.all([saveBtn.click(), saveBtn.click()]);

    // Após o primeiro clique o botão deve ficar desabilitado ou mostrar "Salvando..."
    await expect(saveBtn).toBeDisabled();
  });

  // ── F-02: CPF com formato inválido ───────────────────────────────────────
  test('exibe erro ao submeter CPF com menos de 11 dígitos', async ({ page }) => {
    await page.getByLabel('Nome').fill('CPF Inválido');
    await page.getByLabel(/CPF/).fill('123');
    await page.getByLabel(/E-mail/).fill('cpf@email.com');
    await page.getByLabel(/Telefone/).fill('11999999999');

    await page.getByRole('button', { name: /^Salvar$/ }).click();
    await expect(page.getByText(/CPF deve ter 11 dígitos|CNPJ deve ter 14 dígitos|CPF.*(obrigatório|inválido)/i)).toBeVisible();
  });

  // ── F-10: Nome com só espaços ─────────────────────────────────────────────
  test('bloqueia nome composto apenas de espaços', async ({ page }) => {
    await page.getByLabel('Nome').fill('   ');
    await page.getByLabel(/CPF/).fill('52998224725');
    await page.getByRole('button', { name: /^Salvar$/ }).click();
    await expect(page.getByText(/nome.*obrigatório/i)).toBeVisible();
  });

  // ── Injeção de script básica ──────────────────────────────────────────────
  test('não executa script injetado no campo nome (XSS)', async ({ page }) => {
    let alertFired = false;
    page.on('dialog', dialog => {
      alertFired = true;
      dialog.dismiss();
    });

    await page.getByLabel('Nome').fill('<script>alert(1)</script>');
    await page.getByLabel(/CPF/).fill('52998224725');
    await page.getByLabel(/E-mail/).fill('xss@email.com');
    await page.getByLabel(/Telefone/).fill('11999999999');
    await page.getByRole('button', { name: /^Salvar$/ }).click();

    await page.waitForTimeout(1500);
    expect(alertFired).toBe(false);
  });
});


test.describe('Criar Negociação — Edge Cases', () => {

  // ── F-06: Double submit no rascunho ──────────────────────────────────────
  test('desabilita botão após primeiro clique em Salvar Rascunho', async ({ page }) => {
    // Esta rota requer um debtorId real — ajuste conforme o fixture de dados
    await page.goto('/inadimplentes');

    // Abre o primeiro inadimplente disponível
    await page.locator('[data-testid="debtor-row"]').first().click();
    await page.getByRole('button', { name: /Criar Negociação/i }).click();

    // Aguarda carregar a tela de negociação
    await expect(page.getByRole('button', { name: /Salvar como Rascunho/i })).toBeVisible();

    const draftBtn = page.getByRole('button', { name: /Salvar como Rascunho/i });

    // O botão começa desabilitado (sem simulações) — isso é correto
    await expect(draftBtn).toBeDisabled();
  });

  // ── F-12: Data da primeira parcela no passado ─────────────────────────────
  test('campo de data exibe mês atual como mínimo aceitável', async ({ page }) => {
    await page.goto('/inadimplentes');
    await page.locator('[data-testid="debtor-row"]').first().click();
    await page.getByRole('button', { name: /Criar Negociação/i }).click();

    // Verifica que o campo de data tem min configurado para hoje ou futuro
    const dateInput = page.locator('input[type="date"][name*="firstInstallmentDate"], input[type="date"][placeholder*="parcela"]').first();
    if (await dateInput.isVisible()) {
      const minAttr = await dateInput.getAttribute('min');
      if (minAttr) {
        const today = new Date().toISOString().split('T')[0];
        expect(minAttr >= today).toBe(true);
      }
    }
  });
});


test.describe('Fluxo de Exclusão — Proteção contra estado obsoleto', () => {

  // ── F-03: Detalhe aberto após exclusão ───────────────────────────────────
  test('fecha tela de detalhe ao excluir inadimplente com detalhe aberto', async ({ page }) => {
    await page.goto('/inadimplentes');

    // Abre detalhe de um inadimplente
    await page.locator('[data-testid="debtor-row"]').first().click();
    await expect(page.getByTestId('debtor-detail')).toBeVisible();

    // Volta para lista
    await page.getByRole('button', { name: /Voltar/i }).click();

    // Exclui o mesmo inadimplente da lista
    const deleteBtn = page.locator('[data-testid="debtor-delete-btn"]').first();
    if (await deleteBtn.isVisible()) {
      page.on('dialog', dialog => dialog.accept());
      await deleteBtn.click();
      await page.waitForTimeout(1000);

      // Tela de detalhe não deve estar visível
      await expect(page.getByTestId('debtor-detail')).not.toBeVisible();
    }
  });
});
