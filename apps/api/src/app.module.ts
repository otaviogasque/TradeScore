import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AuditInterceptor } from './shared/interceptors/audit.interceptor';
import { LoggingInterceptor } from './shared/interceptors/logging.interceptor';
import { TimeoutInterceptor } from './shared/interceptors/timeout.interceptor';
import { JwtAuthGuard } from './shared/guards/jwt-auth.guard';
import { SessionCookieMiddleware } from './shared/middlewares/session-cookie.middleware';
import { CsrfMiddleware } from './shared/middlewares/csrf.middleware';
import { PrismaModule } from './infra/prisma/prisma.module';
import { BigQueryModule } from './infra/bigquery/bigquery.module';
import { AsaasModule } from './infra/asaas/asaas.module';
import { CieloModule } from './infra/cielo/cielo.module';
import { PaypalModule } from './infra/paypal/paypal.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CustomersModule } from './modules/customers/customers.module';
import { FinancialTitlesModule } from './modules/financial-titles/financial-titles.module';
import { FinancialSyncModule } from './modules/financial-sync/financial-sync.module';
import { BigQueryWritebackModule } from './modules/bigquery-writeback/bigquery-writeback.module';
import { NegotiationsModule } from './modules/negotiations/negotiations.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { BillingModule } from './modules/billing/billing.module';
import { ReceiptsModule } from './modules/receipts/receipts.module';
import { ReportsModule } from './modules/reports/reports.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuditModule } from './modules/audit/audit.module';
import { SettingsModule } from './modules/settings/settings.module';
import { GuideModule } from './modules/guide/guide.module';
import { HealthModule } from './modules/health/health.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { RolesGuard } from './shared/guards/roles.guard';
import { PermissionsGuard } from './shared/guards/permissions.guard';
import { SharedModule } from './shared/shared.module';
import { GlobalExceptionFilter } from './shared/filters/global-exception.filter';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60000, limit: 100 },
    ]),
    ScheduleModule.forRoot(),
    SharedModule,
    PrismaModule,
    BigQueryModule,
    AsaasModule,
    CieloModule,
    PaypalModule,
    AuthModule,
    UsersModule,
    CustomersModule,
    FinancialTitlesModule,
    FinancialSyncModule,
    BigQueryWritebackModule,
    NegotiationsModule,
    DashboardModule,
    PaymentsModule,
    BillingModule,
    ReceiptsModule,
    ReportsModule,
    NotificationsModule,
    AuditModule,
    SettingsModule,
    GuideModule,
    CampaignsModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CsrfMiddleware).forRoutes('*');
    consumer.apply(SessionCookieMiddleware).forRoutes('*');
  }
}
