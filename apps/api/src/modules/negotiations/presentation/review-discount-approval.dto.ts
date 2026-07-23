import { IsIn } from 'class-validator';

export class ReviewDiscountApprovalDto {
  @IsIn(['approved', 'rejected'])
  decision: 'approved' | 'rejected';
}
