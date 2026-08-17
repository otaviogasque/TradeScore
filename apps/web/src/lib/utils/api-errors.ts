// Traduz as mensagens de erro da API (class-validator/NestJS, em inglês) para
// português, já que o público-alvo do sistema é pt-BR. Usado no interceptor do
// axios para que QUALQUER erro exibido (toast, setError) chegue traduzido.

const FIELD_LABELS: Record<string, string> = {
    name: 'Nome',
    email: 'E-mail',
    phone: 'Telefone',
    cpfCnpj: 'CPF/CNPJ',
    ddi: 'DDI',
    address: 'Endereço',
    number: 'Número',
    complement: 'Complemento',
    city: 'Cidade',
    state: 'Estado',
    zipCode: 'CEP',
    country: 'País',
    profession: 'Profissão',
    totalAmount: 'Valor total',
    proposedAmount: 'Valor proposto',
    totalInstallments: 'Nº de parcelas',
    dueDate: 'Data de vencimento',
    password: 'Senha',
    role: 'Perfil',
    // Faltavam estes, e o efeito era a tela mostrar o nome cru do campo em inglês
    // para o operador: "discountAmount não pode ser menor que 0".
    discountAmount: 'Valor do desconto',
    discountPercent: 'Percentual de desconto',
    plannedInstallments: 'Nº de parcelas planejadas',
    installmentIds: 'Parcelas selecionadas',
    campaignId: 'Campanha',
    customerId: 'Cliente',
    negotiationId: 'Negociação',
    percentage: 'Percentual',
    paymentMethod: 'Forma de pagamento',
    maxInstallments: 'Máx. de parcelas',
    minInstallmentValue: 'Valor mínimo de parcela',
    maxDiscountPercent: 'Desconto máximo',
    startDate: 'Data de início',
    endDate: 'Data de término',
    commissionRate: 'Taxa de comissão',
    fileName: 'Nome do arquivo',
    fileUrl: 'Arquivo',
    reason: 'Motivo',
    label: 'Identificação',
    street: 'Logradouro',
    district: 'Bairro',
};

const labelFor = (field: string): string => FIELD_LABELS[field] ?? field;

// Mensagens completas (não parametrizadas) que aparecem com frequência.
const WHOLE_MESSAGE_MAP: Record<string, string> = {
    'Unauthorized': 'Não autorizado',
    'Forbidden': 'Acesso negado',
    'Forbidden resource': 'Acesso negado',
    'Bad Request': 'Requisição inválida',
    'Not Found': 'Recurso não encontrado',
    'Internal server error': 'Erro interno do servidor',
    'Conflict': 'Conflito de dados',
};

type Rule = [RegExp, (m: RegExpMatchArray) => string];

// Padrões parametrizados do class-validator. A ordem importa pouco pois os
// padrões são mutuamente exclusivos.
const RULES: Rule[] = [
    [/^(\w+) must be shorter than or equal to (\d+) characters$/, m => `${labelFor(m[1])} deve ter no máximo ${m[2]} caracteres`],
    [/^(\w+) must be longer than or equal to (\d+) characters$/, m => `${labelFor(m[1])} deve ter no mínimo ${m[2]} caracteres`],
    [/^(\w+) should not be empty$/, m => `${labelFor(m[1])} é obrigatório`],
    [/^(\w+) must be an email$/, () => 'E-mail inválido'],
    [/^(\w+) must be a string$/, m => `${labelFor(m[1])} deve ser um texto`],
    [/^(\w+) must be a number( conforming to the specified constraints)?$/, m => `${labelFor(m[1])} deve ser um número`],
    [/^(\w+) must be an integer number$/, m => `${labelFor(m[1])} deve ser um número inteiro`],
    [/^(\w+) must be a positive number$/, m => `${labelFor(m[1])} deve ser positivo`],
    [/^(\w+) must not be less than (\d+)$/, m => `${labelFor(m[1])} não pode ser menor que ${m[2]}`],
    [/^(\w+) must not be greater than (\d+)$/, m => `${labelFor(m[1])} não pode ser maior que ${m[2]}`],
    [/^(\w+) must be a boolean value$/, m => `${labelFor(m[1])} deve ser verdadeiro ou falso`],
    [/^(\w+) must be a valid (ISO 8601 )?date( string)?$/, m => `${labelFor(m[1])} deve ser uma data válida`],
    [/^property (\w+) should not exist$/, m => `O campo ${labelFor(m[1])} não é permitido`],
    [/^(\w+) must be one of the following values: (.+)$/, m => `${labelFor(m[1])} deve ser um dos valores: ${m[2]}`],
];

/** Traduz uma única mensagem de validação; devolve a original se não reconhecer. */
export function translateApiMessage(raw: string): string {
    const trimmed = raw.trim();
    if (WHOLE_MESSAGE_MAP[trimmed]) return WHOLE_MESSAGE_MAP[trimmed];
    for (const [re, fn] of RULES) {
        const match = trimmed.match(re);
        if (match) return fn(match);
    }
    return trimmed;
}

/**
 * Recebe o payload de erro cru da API (string JSON, string simples ou objeto) e
 * devolve uma mensagem amigável, em português e pronta para exibir.
 */
export function getFriendlyApiError(
    raw: unknown,
    fallback = 'Ocorreu um erro. Tente novamente.',
): string {
    if (raw == null || raw === '') return fallback;

    // Extrai a(s) mensagem(ns) do payload, seja ele string JSON, objeto ou texto.
    let messages: string[] = [];
    const collect = (payload: unknown) => {
        if (typeof payload === 'string') {
            try {
                collect(JSON.parse(payload));
            } catch {
                messages = [payload];
            }
            return;
        }
        if (Array.isArray(payload)) {
            messages = payload.map(String);
            return;
        }
        if (payload && typeof payload === 'object') {
            const msg = (payload as { message?: unknown }).message;
            if (Array.isArray(msg)) messages = msg.map(String);
            else if (typeof msg === 'string') messages = [msg];
            else messages = [String(msg ?? '')];
            return;
        }
        messages = [String(payload)];
    };
    collect(raw);

    const translated = messages
        .map(m => translateApiMessage(m))
        .filter(Boolean);

    return translated.length ? translated.join('\n') : fallback;
}
