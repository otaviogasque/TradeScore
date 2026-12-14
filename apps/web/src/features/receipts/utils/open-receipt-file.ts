import { toast } from 'sonner';
import { receiptsService } from '../services/receipts.service';

/**
 * Abre o arquivo de um comprovante numa aba nova, sempre com URL gerada na hora.
 *
 * Antes cada tela usava a `fileUrl` que veio na listagem, carregada quando a tela
 * abriu. Essa URL do S3 vale 15 min: depois disso o clique mostrava o erro de
 * link expirado, e só recarregar a página (nova listagem, nova URL) resolvia.
 *
 * Data URI (registro antigo ou ambiente sem S3) vira blob: o Chrome não navega
 * aba nova para `data:` e abria em branco.
 */
export async function openReceiptFile(receiptId: string): Promise<void> {
    // A aba abre JÁ, ainda dentro do clique: aberta depois do `await`, o bloqueador
    // de pop-up do navegador pode barrar.
    const aba = window.open('', '_blank');
    try {
        const { url } = await receiptsService.getFile(receiptId);
        const destino = url.startsWith('data:') ? blobUrlFromDataUri(url) : url;
        if (aba) {
            aba.opener = null;
            aba.location.href = destino;
        } else {
            window.open(destino, '_blank', 'noopener,noreferrer');
        }
    } catch (err) {
        aba?.close();
        toast.error(err instanceof Error && err.message ? err.message : 'Não foi possível abrir o comprovante.');
    }
}

function blobUrlFromDataUri(dataUri: string): string {
    const [cabecalho, base64] = dataUri.split(',', 2);
    const mime = /^data:([^;]+)/.exec(cabecalho)?.[1] ?? 'application/octet-stream';
    const binario = atob(base64 ?? '');
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    // Tempo de sobra para a aba carregar; depois libera a memória.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return url;
}
