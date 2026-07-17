import { afterEach, describe, expect, it, vi } from "vitest";
import { capturePaypalOrder, CheckoutApiError, fetchPublicCheckout, submitCieloCardPayment } from "./api";

function mockFetchOnce(response: { ok: boolean; status?: number; json: () => Promise<any> }) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: response.ok,
      status: response.status ?? (response.ok ? 200 : 400),
      json: response.json,
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchPublicCheckout", () => {
  it("retorna o checkout quando a resposta é ok", async () => {
    const payload = { customerName: "Fulano", charge: { id: "c1", status: "PENDING" } };
    mockFetchOnce({ ok: true, json: async () => payload });

    const result = await fetchPublicCheckout("c1", "tok");
    expect(result).toEqual(payload);
  });

  it("lança CheckoutApiError com a mensagem do backend quando falha", async () => {
    mockFetchOnce({ ok: false, status: 404, json: async () => ({ message: "Cobrança não encontrada" }) });

    await expect(fetchPublicCheckout("bad-id", "tok")).rejects.toMatchObject({
      status: 404,
      message: "Cobrança não encontrada",
    });
  });

  it("usa mensagem genérica quando o corpo de erro não é JSON válido", async () => {
    mockFetchOnce({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error("not json");
      },
    });

    await expect(fetchPublicCheckout("c1", "tok")).rejects.toMatchObject({
      status: 502,
      message: "Não foi possível carregar os dados do pagamento.",
    });
  });

  it("o erro lançado é uma instância de CheckoutApiError", async () => {
    mockFetchOnce({ ok: false, status: 401, json: async () => ({ message: "Token inválido" }) });

    try {
      await fetchPublicCheckout("c1", "bad-token");
      expect.unreachable("deveria ter lançado");
    } catch (err) {
      expect(err).toBeInstanceOf(CheckoutApiError);
      expect((err as CheckoutApiError).status).toBe(401);
    }
  });
});

describe("submitCieloCardPayment", () => {
  it("envia só o campo card no corpo — nunca amount/installments", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "c1", method: "CREDIT_CARD", status: "CONFIRMED", amount: "100.00" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await submitCieloCardPayment("charge-1", "tok", {
      number: "4111111111111111",
      holder: "Fulano",
      expirationDate: "12/2030",
      securityCode: "123",
      brand: "Visa",
    });

    const [, options] = fetchMock.mock.calls[0];
    const sentBody = JSON.parse(options.body);
    expect(Object.keys(sentBody)).toEqual(["card"]);
    expect(sentBody.card.number).toBe("4111111111111111");
  });

  it("propaga CheckoutApiError quando o pagamento é recusado com erro HTTP", async () => {
    mockFetchOnce({ ok: false, status: 422, json: async () => ({ message: "Cartão recusado" }) });

    await expect(
      submitCieloCardPayment("charge-1", "tok", {
        number: "4111111111111111",
        holder: "Fulano",
        expirationDate: "12/2030",
        securityCode: "123",
        brand: "Visa",
      }),
    ).rejects.toMatchObject({ status: 422, message: "Cartão recusado" });
  });
});

describe("capturePaypalOrder", () => {
  it("lança erro genérico quando falha sem corpo JSON", async () => {
    mockFetchOnce({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error("not json");
      },
    });

    await expect(capturePaypalOrder("charge-1", "tok")).rejects.toMatchObject({
      status: 500,
      message: "Não foi possível confirmar o pagamento com o PayPal.",
    });
  });
});
