import { describe, expect, it } from "vitest";
import { isValidCardNumber, isValidExpirationDate, isValidSecurityCode } from "./card-validation";

describe("isValidCardNumber", () => {
  it("aceita um número real que passa no Luhn", () => {
    // Número de teste padrão da Visa (sandbox), passa no algoritmo de Luhn.
    expect(isValidCardNumber("4111111111111111")).toBe(true);
  });

  it("aceita com espaços entre os grupos de dígitos", () => {
    expect(isValidCardNumber("4111 1111 1111 1111")).toBe(true);
  });

  it("rejeita um número que falha no Luhn (último dígito alterado)", () => {
    expect(isValidCardNumber("4111111111111112")).toBe(false);
  });

  it("rejeita menos de 13 dígitos", () => {
    expect(isValidCardNumber("123456789012")).toBe(false);
  });

  it("rejeita mais de 19 dígitos", () => {
    expect(isValidCardNumber("12345678901234567890")).toBe(false);
  });

  it("rejeita quando contém letras", () => {
    expect(isValidCardNumber("411111111111111a")).toBe(false);
  });

  it("rejeita string vazia", () => {
    expect(isValidCardNumber("")).toBe(false);
  });
});

describe("isValidSecurityCode", () => {
  it("aceita 3 dígitos", () => {
    expect(isValidSecurityCode("123")).toBe(true);
  });

  it("aceita 4 dígitos (Amex)", () => {
    expect(isValidSecurityCode("1234")).toBe(true);
  });

  it("rejeita 2 dígitos", () => {
    expect(isValidSecurityCode("12")).toBe(false);
  });

  it("rejeita 5 dígitos", () => {
    expect(isValidSecurityCode("12345")).toBe(false);
  });

  it("rejeita letras", () => {
    expect(isValidSecurityCode("12a")).toBe(false);
  });

  it("rejeita string vazia", () => {
    expect(isValidSecurityCode("")).toBe(false);
  });
});

describe("isValidExpirationDate", () => {
  function futureMonthYear(monthsAhead: number): { month: number; year: number } {
    const d = new Date();
    d.setMonth(d.getMonth() + monthsAhead, 1);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  }

  it("aceita um mês/ano futuro (formato MM/AAAA)", () => {
    const { month, year } = futureMonthYear(12);
    expect(isValidExpirationDate(`${String(month).padStart(2, "0")}/${year}`)).toBe(true);
  });

  it("aceita ano com 2 dígitos (normaliza pra 20XX)", () => {
    const { month, year } = futureMonthYear(12);
    expect(isValidExpirationDate(`${String(month).padStart(2, "0")}/${String(year).slice(-2)}`)).toBe(true);
  });

  it("aceita o mês atual (ainda não expirou)", () => {
    const { month, year } = futureMonthYear(0);
    expect(isValidExpirationDate(`${String(month).padStart(2, "0")}/${year}`)).toBe(true);
  });

  it("rejeita um mês/ano já vencido", () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    expect(isValidExpirationDate(`01/${d.getFullYear()}`)).toBe(false);
  });

  it("rejeita mês inválido (13)", () => {
    expect(isValidExpirationDate("13/2099")).toBe(false);
  });

  it("rejeita mês inválido (0)", () => {
    expect(isValidExpirationDate("00/2099")).toBe(false);
  });

  it("rejeita formato incompleto", () => {
    expect(isValidExpirationDate("12/")).toBe(false);
    expect(isValidExpirationDate("")).toBe(false);
  });
});
