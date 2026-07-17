import { afterEach, describe, expect, it, vi } from "vitest";
import { capturePaypalOrder, CheckoutApiError, fetchPublicCheckout } from "./api";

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
