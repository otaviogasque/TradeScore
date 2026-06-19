import { Injectable } from "@nestjs/common";
import { AuditRepository } from "../infra/audit.repository";

@Injectable()
export class ListAuditUseCase {
  constructor(private readonly auditRepository: AuditRepository) {}

  async execute(filters?: { userId?: string; module?: string }) {
    return this.auditRepository.findAll(filters);
  }
}

/** Isso é um teste*/
