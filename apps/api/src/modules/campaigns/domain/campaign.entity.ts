export function toCampaignResponse(campaign: any) {
  return {
    ...campaign,
    maxDiscountPercent: campaign.maxDiscountPercent != null ? Number(campaign.maxDiscountPercent) : null,
  };
}
