import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CieloCardPaymentForm } from "./cielo-card-payment-form";
import { CheckoutApiError } from "@/lib/api";

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return { ...actual, submitCieloCardPayment: vi.fn() };
});

import { submitCieloCardPayment } from "@/lib/api";

// Número de teste padrão (Visa), válido no Luhn.
const VALID_CARD_NUMBER = "4111111111111111";

function futureExpiration(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 3);
  return `12/${d.getFullYear()}`;
}

async function fillValidCard(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByPlaceholderText("Número do cartão"), VALID_CARD_NUMBER);
  await user.type(screen.getByPlaceholderText("Nome impresso no cartão"), "Fulano de Tal");
  await user.type(screen.getByPlaceholderText("MM/AAAA"), futureExpiration().replace("/", ""));
  await user.type(screen.getByPlaceholderText("CVV"), "123");
}

function renderForm(onPaid = vi.fn()) {
  render(
    <CieloCardPaymentForm chargeId="charge-1" token="tok" amount="150.00" installments={3} onPaid={onPaid} />,
  );
  return { onPaid };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("CieloCardPaymentForm", () => {
  it("bloqueia o envio com número de cartão inválido, sem chamar a API", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByPlaceholderText("Número do cartão"), "1234");
    await user.type(screen.getByPlaceholderText("Nome impresso no cartão"), "Fulano");
    await user.type(screen.getByPlaceholderText("MM/AAAA"), futureExpiration().replace("/", ""));
    await user.type(screen.getByPlaceholderText("CVV"), "123");
    await user.click(screen.getByRole("button", { name: /pagar/i }));

    expect(await screen.findByText(/número do cartão inválido/i)).toBeInTheDocument();
    expect(submitCieloCardPayment).not.toHaveBeenCalled();
  });

  it("bloqueia o envio com validade vencida", async () => {
    const user = userEvent.setup();
    renderForm();

    await fillValidCard(user);
    await user.clear(screen.getByPlaceholderText("MM/AAAA"));
    await user.type(screen.getByPlaceholderText("MM/AAAA"), "012020");
    await user.click(screen.getByRole("button", { name: /pagar/i }));

    expect(await screen.findByText(/validade inválida ou o cartão já está vencido/i)).toBeInTheDocument();
    expect(submitCieloCardPayment).not.toHaveBeenCalled();
  });

  it("bloqueia o envio com CVV muito curto", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByPlaceholderText("Número do cartão"), VALID_CARD_NUMBER);
    await user.type(screen.getByPlaceholderText("Nome impresso no cartão"), "Fulano");
    await user.type(screen.getByPlaceholderText("MM/AAAA"), futureExpiration().replace("/", ""));
    await user.type(screen.getByPlaceholderText("CVV"), "1");
    await user.click(screen.getByRole("button", { name: /pagar/i }));

    expect(await screen.findByText(/cvv inválido/i)).toBeInTheDocument();
    expect(submitCieloCardPayment).not.toHaveBeenCalled();
  });

  it("filtra letras digitadas no número do cartão e no CVV", async () => {
    const user = userEvent.setup();
    renderForm();

    const numberInput = screen.getByPlaceholderText("Número do cartão") as HTMLInputElement;
    const cvvInput = screen.getByPlaceholderText("CVV") as HTMLInputElement;

    await user.type(numberInput, "abc4111abc");
    await user.type(cvvInput, "ab1c2");

    expect(numberInput.value).toBe("4111");
    expect(cvvInput.value).toBe("12");
  });

  it("chama onPaid quando o pagamento é confirmado", async () => {
    vi.mocked(submitCieloCardPayment).mockResolvedValue({
      id: "charge-1",
      method: "CREDIT_CARD",
      status: "CONFIRMED",
      amount: "150.00",
    });
    const user = userEvent.setup();
    const { onPaid } = renderForm();

    await fillValidCard(user);
    await user.click(screen.getByRole("button", { name: /pagar/i }));

    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
  });

  it("mostra 'pagamento recusado' e limpa número/CVV/validade quando o gateway recusa", async () => {
    vi.mocked(submitCieloCardPayment).mockResolvedValue({
      id: "charge-1",
      method: "CREDIT_CARD",
      status: "FAILED",
      amount: "150.00",
    });
    const user = userEvent.setup();
    renderForm();

    await fillValidCard(user);
    await user.click(screen.getByRole("button", { name: /pagar/i }));

    expect(await screen.findByText(/pagamento recusado/i)).toBeInTheDocument();
    expect((screen.getByPlaceholderText("Número do cartão") as HTMLInputElement).value).toBe("");
    expect((screen.getByPlaceholderText("CVV") as HTMLInputElement).value).toBe("");
    expect((screen.getByPlaceholderText("MM/AAAA") as HTMLInputElement).value).toBe("");
    // Nome do titular não é dado sensível — não precisa ser limpo.
    expect((screen.getByPlaceholderText("Nome impresso no cartão") as HTMLInputElement).value).toBe("Fulano de Tal");
  });

  it("mostra a mensagem de erro do gateway e limpa os campos sensíveis quando a chamada falha", async () => {
    vi.mocked(submitCieloCardPayment).mockRejectedValue(new CheckoutApiError(422, "Cartão recusado pela operadora"));
    const user = userEvent.setup();
    renderForm();

    await fillValidCard(user);
    await user.click(screen.getByRole("button", { name: /pagar/i }));

    expect(await screen.findByText("Cartão recusado pela operadora")).toBeInTheDocument();
    expect((screen.getByPlaceholderText("Número do cartão") as HTMLInputElement).value).toBe("");
  });

  it("desabilita o botão de pagar enquanto a submissão está em andamento", async () => {
    let resolvePromise: (value: any) => void = () => {};
    vi.mocked(submitCieloCardPayment).mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = resolve;
      }),
    );
    const user = userEvent.setup();
    renderForm();

    await fillValidCard(user);
    const button = screen.getByRole("button", { name: /pagar/i });
    await user.click(button);

    expect(screen.getByRole("button", { name: /processando/i })).toBeDisabled();

    resolvePromise({ id: "charge-1", method: "CREDIT_CARD", status: "CONFIRMED", amount: "150.00" });
    await waitFor(() => expect(screen.getByRole("button", { name: /pagar/i })).not.toBeDisabled());
  });
});
