# apps/checkout — Checkout público do TradeScore

App público e independente (Next.js), servido em `payment.tradestars.com.br`, onde o
cliente final conclui o pagamento de uma negociação já criada por um operador interno.

Não tem autenticação de sessão/login — o acesso é feito por um link com token assinado
(`/sale/{negotiationId}?token=...`), gerado pelo painel interno (`apps/web`) através do
endpoint `GET /billing/negotiations/:negotiationId/checkout-link` (protegido, uso interno).

## Regras de domínio

- Nunca cria, cancela ou altera uma negociação/cobrança — é estritamente uma tela de
  conclusão de pagamento sobre dados já configurados pelo operador.
- Não existe seleção de valor, parcelas ou método pelo cliente final — a página apenas
  exibe os métodos (Pix/Boleto/Cartão) já habilitados na negociação.
- Cartão de crédito é um redirecionamento direto (nova aba) para a própria página de
  checkout hospedada pela Asaas (`Charge.checkoutUrl`) — nenhum dado de cartão trafega
  pelo TradeScore. Uma tentativa anterior embutia essa página via iframe, mas a Asaas
  bloqueia deliberadamente esse embutimento (X-Frame-Options/CSP, prática padrão de
  gateways de pagamento), confirmado em teste real — por isso o redirecionamento direto.
- Atualização de status é só por polling (a cada 10s) do endpoint de leitura pública —
  não existe endpoint de "atualizar status" dedicado nesta superfície.

## Desenvolvimento

```
npm run dev --workspace=checkout
```

Sobe em `http://localhost:3002`, com `/api/*` redirecionado para a API local
(`http://localhost:3001/api/*` — ver `next.config.ts`).

## Variáveis de ambiente (na API, não neste app)

- `CHECKOUT_LINK_SECRET` — segredo do token assinado do link público.
- `CHECKOUT_PUBLIC_URL` — URL base deste app, usada para montar o link retornado pelo
  endpoint interno de geração de link (ex.: `http://localhost:3002` em desenvolvimento).
