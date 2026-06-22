// Type definitions have been moved to feature-level type files.
// This file re-exports them for backward compatibility.

export type { UserRole, User, UserFilters, UserFormData } from '@/features/users/types/user.types';

export type {
    DebtorStatus,
    InstallmentStatus,
    Installment,
    Debtor,
    DebtorFilters,
    DebtorStats,
} from '@/features/debtors/types/debtor.types';

export type {
    NegotiationStatus,
    NegotiationInstallment,
    SalePaymentMethod,
    Negotiation,
    NegotiationFilters,
    PaymentSimulation,
} from '@/features/negotiations/types/negotiation.types';

export type {
    PaymentStatus,
    PaymentMethodType,
    PaymentMethodMethod,
    PaymentLink,
    PaymentMethod,
    PaymentLinkFilters,
    PaymentStats,
} from '@/features/payments/types/payment.types';

export type { ActivityLog, AuditLog, AuditAction, AuditModule, AuditFilters } from '@/features/audit/types';

export type {
    ReceiptStatus,
    Receipt,
    CreateReceiptInput,
    UpdateReceiptStatusInput,
} from '@/features/receipts/types';
