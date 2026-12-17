# Scripts operacionais

JavaScript puro, rodados à mão com `node`, a partir de `apps/api`. Não fazem
parte do build nem são importados pela aplicação — por isso ficam aqui e não em
`src/scripts/`, que é código TypeScript compilado e exposto via `npm run`.

Todos leem `apps/api/.env` e **todos os que escrevem têm modo de simulação por
padrão**: sem `--aplicar` nada é alterado. Rode a simulação primeiro, sempre.

## backup-tabelas.js

Exporta para CSV as tabelas do fluxo de inadimplência (`customers`,
`financial_titles`, `installments`, `sync_source_records`, `sync_runs`), com um
`manifesto.json` das contagens.

```
node ./scripts/backup-tabelas.js <diretorio-destino>
```

Existe porque não há `pg_dump` nas máquinas de desenvolvimento. Use antes de
qualquer carga ou limpeza em massa.

## simular-recarga-sync.js

Prevê o resultado de uma recarga do financial-sync **sem tocar no banco**. Usa
as peças reais do pipeline (adapter de CSV, agrupamento do mapper e as duas
consultas de idempotência do `RunFinancialSyncUseCase`), então o número previsto
é o que a carga de verdade faria.

```
node ./scripts/simular-recarga-sync.js <caminho-do-csv>
```

Para gerar o CSV da origem:

```
bq --project_id=leads-ts query --use_legacy_sql=false --format=csv --max_rows=200000 \
  'SELECT id, real_id, data_vencimento, dias_atraso, cliente, descricao, forma_recebimento,
          centro_custo, unidade, parcela, parcelas_total, valor, valor_cents, eh_distrato,
          profile, email, telefone, _carregado_em
   FROM `leads-ts.Financeiro.inadimplentes`' > inadimplentes.csv
```

## reconciliar-parcelas-sync.js

Compara, grupo a grupo, a contagem de parcelas no Postgres com a da origem no
BigQuery, e remove o excedente.

```
node ./scripts/reconciliar-parcelas-sync.js              # simulação
node ./scripts/reconciliar-parcelas-sync.js --aplicar    # executa
```

Duas propriedades importantes:

- **Piso de segurança**: nenhum grupo é reduzido a zero. Grupo sem
  correspondência na origem (cliente quitou e saiu da carteira) fica com uma
  parcela e é reportado para conferência manual.
- **Grava um diário** do que descartou (com o ledger de cada linha) em arquivo
  temporário antes de apagar, então a operação é reversível.

Atenção ao interpretar: a origem tem linhas **genuinamente repetidas** em
conteúdo, distinguíveis só pelo `id` — um cliente com 5 linhas de mesmo
vencimento e `parcela=0` é normal. Por isso o invariante correto é "contagem no
banco igual à da origem", e **não** "nenhuma parcela repetida por
(título, sequência, vencimento)". Essa segunda métrica acusa falso positivo.

## diagnosticar-banco.js

Lista sessões ativas, bloqueios e transações abertas no Postgres. Serve quando
uma operação parece travada.

```
node ./scripts/diagnosticar-banco.js
```

Sintoma que ele esclarece: um `DELETE` que parece pendurado normalmente está
ativo e lento (falta de índice), não bloqueado — os dois casos se distinguem
pela coluna de locks não concedidos.

## listar-negociacoes-quitadas-indevidamente.js

Somente leitura. Lista as negociações parceladas que a aprovação manual
concluiu indevidamente antes da correção de 07/12/2026 (status `COMPLETED`,
mais de 1 parcela ou linha de entrada, nenhuma cobrança `CONFIRMED`).

```
node ./scripts/listar-negociacoes-quitadas-indevidamente.js [AAAA-MM-DD]
```

O argumento é a data mínima de criação (padrão `2026-11-01`).

## corrigir-negociacoes-quitadas-indevidamente.js

Corrige as negociações listadas pelo script acima, levando cada uma ao estado
que a regra de 07/12/2026 produziria: com entrada → `AGREED` com só a entrada
como recebida; sem entrada → `IN_PROGRESS`, recebido 0 (marcada REVISAR). As
parcelas originais que o bug pagou voltam a `RENEGOTIATED` e o título é
recalculado. **Simulação por padrão.**

```
node ./scripts/corrigir-negociacoes-quitadas-indevidamente.js            # simula
node ./scripts/corrigir-negociacoes-quitadas-indevidamente.js --aplicar --backup=antes.json
```

Não recria cobranças canceladas no gateway (a saída avisa quais negociações
ficaram sem cobrança ativa) nem mexe em comprovantes, comissão ou BigQuery.
Cada negociação roda em transação própria e é reconferida antes de gravar.
