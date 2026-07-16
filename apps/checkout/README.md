# apps/checkout — Checkout público do TradeScore

App público e independente (Next.js), servido em `payment.tradestars.com.br`, onde o
cliente final conclui o pagamento de UMA cobrança específica já criada por um operador
interno.

Não tem autenticação de sessão/login — o acesso é feito por um link com token assinado
(`/charge/{chargeId}?token=...`), gerado pelo painel interno (`apps/web`) através do
endpoint `GET /billing/charges/:chargeId/checkout-link` (protegido, uso interno). Cada
forma de pagamento configurada numa negociação (Pix, boleto, cartão Asaas, cartão Cielo)
tem o SEU PRÓPRIO link — não existe um link único mostrando todas as cobranças juntas.

## Regras de domínio

- Nunca cria, cancela ou altera uma negociação/cobrança pré-existente sem que o próprio
  cliente inicie a ação (ver exceção do pagamento por cartão via Cielo, abaixo).
- Não existe seleção de valor ou parcelamento pelo cliente final para as cobranças já
  configuradas (Pix/Boleto/Cartão Asaas) — a página apenas exibe o que o operador já
  criou.
- Cartão de crédito via **Asaas** é um redirecionamento direto (nova aba) para a própria
  página de checkout hospedada pela Asaas (`Charge.checkoutUrl`) — nenhum dado de cartão
  trafega pelo TradeScore. Uma tentativa anterior embutia essa página via iframe, mas a
  Asaas bloqueia deliberadamente esse embutimento (X-Frame-Options/CSP, prática padrão de
  gateways de pagamento), confirmado em teste real — por isso o redirecionamento direto.
- Cartão de crédito via **Cielo** segue o MESMO modelo do cartão Asaas — o operador cria
  a cobrança de antemão (escolhendo Cielo como gateway ao gerar os links de pagamento da
  negociação, com o número de parcelas já definido), e ela só aparece no checkout público
  se existir. A diferença é só na conclusão: em vez de redirecionar para uma página
  hospedada, um formulário próprio (`CieloCardPaymentForm`) aparece no lugar do
  redirecionamento padrão, coleta os dados do cartão e envia direto para `POST
  /public/charges/:chargeId/cielo/card`, que resolve ESSA MESMA cobrança (nunca cria uma
  nova) — decisão deliberada de trazer o TradeScore para dentro do escopo de coleta de
  dado sensível de cartão numa superfície pública (avaliado explicitamente antes de
  implementar). Mitigações aplicadas: (a) o valor cobrado é sempre o da cobrança que o
  operador já configurou — o cliente nunca digita um valor; (b) as parcelas também são as
  que o operador definiu antecipadamente, nunca escolhidas pelo cliente; (c) o endpoint tem
  um limite de taxa bem mais rígido que o padrão da API (5 requisições/minuto) contra
  tentativas automatizadas de teste de cartões roubados ("card testing"); (d) o dado de
  cartão nunca é persistido nem logado pelo TradeScore — só trafega em memória até a
  chamada síncrona à Cielo; (e) se a cobrança não existir mais nesse status, o formulário
  simplesmente não aparece — mesma regra de "só mostra o que já foi habilitado" das outras
  formas de pagamento.
- Atualização de status das cobranças já existentes é só por polling (a cada 10s) do
  endpoint de leitura pública — não existe endpoint de "atualizar status" dedicado.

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
