export function validateCampaignDates(startDate: Date, endDate: Date): string[] {
  const errors: string[] = [];
  if (isNaN(startDate.getTime())) errors.push('Data de início inválida');
  if (isNaN(endDate.getTime())) errors.push('Data de término inválida');
  if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime()) && endDate < startDate) {
    errors.push('Data de término não pode ser anterior à data de início');
  }
  return errors;
}

export interface CampaignLike {
  startDate: Date;
  endDate: Date;
  isActive: boolean;
  deletedAt: Date | null;
}

/**
 * Uma campanha só vale como "condição especial" no momento da negociação se
 * estiver ativa, não removida, e a data atual cair dentro do período
 * [startDate, endDate] (inclusive nas duas pontas).
 */
export function isCampaignApplicable(campaign: CampaignLike, today: Date = new Date()): boolean {
  if (campaign.deletedAt) return false;
  if (!campaign.isActive) return false;
  return today >= campaign.startDate && today <= campaign.endDate;
}
