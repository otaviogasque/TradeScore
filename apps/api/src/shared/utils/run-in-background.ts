import { waitUntil } from '@vercel/functions';

// Tarefa que não deve atrasar a resposta. Na Vercel a função é congelada assim
// que a resposta sai, e uma promise solta morre no meio (comissão e Pipedrive
// sumiam assim). waitUntil mantém a função viva até ela terminar; fora da Vercel
// (local, testes) a promise só roda normalmente. Nunca rejeita.
export function runInBackground(task: Promise<unknown>): void {
  waitUntil(task.catch(() => {}));
}
