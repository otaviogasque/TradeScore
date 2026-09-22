-- Cache compartilhado entre as instâncias serverless.
--
-- O cache do dashboard era um Map na memória do processo: na Vercel cada
-- instância nasce com ele vazio, então o TTL de 30s quase nunca era aproveitado
-- e praticamente todo acesso pagava a agregação inteira. Esta tabela deixa uma
-- instância reaproveitar o que a outra já calculou, sem Redis nem serviço novo.
CREATE TABLE IF NOT EXISTS "shared_cache" (
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_cache_pkey" PRIMARY KEY ("key")
);

-- Sem índice em expiresAt: toda leitura é pela chave primária. São poucas
-- chaves (dashboard-stats:all e uma por operador), cada uma sobrescrita no
-- lugar pelo upsert, então não há varredura nem crescimento com o uso.
