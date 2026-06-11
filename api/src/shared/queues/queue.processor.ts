import { Processor, Process } from '@nestjs/bull';
import type { Job } from 'bull';
import { AppLogger } from '../logger/logger.service';
import { Injectable } from '@nestjs/common';

@Injectable()
@Processor('reports')
export class QueueProcessor {
    constructor(private readonly logger: AppLogger) { }

    @Process('generate-report')
    async handleGenerateReport(job: Job) {
        this.logger.log(`Processando relatório: ${JSON.stringify(job.data)}`, 'QueueProcessor');
        // Lógica de geração de relatório aqui
        return { status: 'completed', jobId: job.id };
    }

    @Process('send-notification')
    async handleSendNotification(job: Job) {
        this.logger.log(`Enviando notificação: ${JSON.stringify(job.data)}`, 'QueueProcessor');
        // Lógica de envio de notificação aqui
        return { status: 'completed', jobId: job.id };
    }

    @Process('process-file')
    async handleProcessFile(job: Job) {
        this.logger.log(`Processando arquivo: ${JSON.stringify(job.data)}`, 'QueueProcessor');
        // Lógica de processamento de arquivo aqui
        return { status: 'completed', jobId: job.id };
    }
}