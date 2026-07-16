"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CheckoutApiError, capturePaypalOrder } from "@/lib/api";

// Página de retorno do PayPal (Orders, à vista) — o cliente aprovou a order no site
// do PayPal e foi redirecionado de volta pra cá. O PayPal acrescenta seus próprios
// "token"/"PayerID" na URL, por isso o NOSSO token assinado vem num parâmetro
// diferente ("t"), definido quando a order foi criada (ver
// CreatePaypalOrderChargeUseCase) — evita colisão de nome com os parâmetros do
// PayPal. Captura o pagamento de verdade (a aprovação sozinha não cobra nada ainda)
// e depois manda o cliente pra página normal da cobrança.
export default function PaypalReturnPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const ourToken = searchParams.get("t") ?? "";

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function capture() {
      try {
        await capturePaypalOrder(params.id, ourToken);
        if (cancelled) return;
        setStatus("success");
        setTimeout(() => {
          if (!cancelled) router.replace(`/charge/${params.id}?token=${encodeURIComponent(ourToken)}`);
        }, 2000);
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setError(
          err instanceof CheckoutApiError
            ? err.message
            : "Não foi possível confirmar o pagamento. Tente novamente em instantes.",
        );
      }
    }

    capture();
    return () => {
      cancelled = true;
    };
  }, [params.id, ourToken, router]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-lg border border-[var(--border)] bg-white p-6 text-center">
        {status === "loading" && (
          <p className="text-[var(--muted)]">Confirmando seu pagamento com o PayPal...</p>
        )}
        {status === "success" && (
          <>
            <h1 className="mb-2 text-lg font-semibold">Pagamento confirmado!</h1>
            <p className="text-sm text-[var(--muted)]">Redirecionando...</p>
          </>
        )}
        {status === "error" && (
          <>
            <h1 className="mb-2 text-lg font-semibold">Não foi possível confirmar o pagamento</h1>
            <p className="mb-4 text-sm text-[var(--muted)]">{error}</p>
            <a
              href={`/charge/${params.id}?token=${encodeURIComponent(ourToken)}`}
              className="inline-block rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
            >
              Voltar para o pagamento
            </a>
          </>
        )}
      </div>
    </main>
  );
}
