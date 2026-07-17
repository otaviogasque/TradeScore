import { describe, expect, it } from "vitest";
import { formatCurrency, formatDate } from "./format";

describe("formatCurrency", () => {
  it("formata um valor string em BRL", () => {
    expect(formatCurrency("150.00")).toContain("150,00");
  });

  it("formata um valor numérico", () => {
    expect(formatCurrency(1234.5)).toContain("1.234,50");
  });

  it("formata zero", () => {
    expect(formatCurrency("0")).toContain("0,00");
  });

  it("formata valor negativo", () => {
    expect(formatCurrency("-50.00")).toContain("50,00");
    expect(formatCurrency("-50.00")).toMatch(/-/);
  });
});

describe("formatDate", () => {
  it("formata uma data ISO em formato longo pt-BR", () => {
    const result = formatDate("2026-07-17");
    expect(result).toMatch(/2026/);
  });
});
