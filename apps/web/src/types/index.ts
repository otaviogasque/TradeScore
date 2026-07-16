// Type definitions have been moved to feature-level type files.
// This file re-exports them for backward compatibility.

export type { UserRole, User, UserFilters, UserFormData } from '@/features/users/types/user.types';

export type {
    CustomerStatus,
    InstallmentStatus,
    Installment,
    FinancialTitleStatus,
    FinancialTitle,
    Customer,
    CustomerFilters,
    CustomerStats,
} from '@/features/customers/types/customer.types';

export type {
    NegotiationStatus,
    SalePaymentMethod,
    Negotiation,
    NegotiationFilters,
    PaymentSimulation,
} from '@/features/negotiations/types/negotiation.types';

export type {
    PaymentStatus,
    PaymentMethodType,
    PaymentMethodMethod,
    PaymentMethodGateway,
    PaymentMethodInstallmentDateRule,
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
