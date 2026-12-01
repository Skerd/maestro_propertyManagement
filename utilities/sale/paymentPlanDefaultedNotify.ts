import type {ObjectId} from "mongodb";
import {emitNotificationEvent} from "@coreModule/domain/notifications/notificationEventBus";
import {nestedEntityToRef} from "@coreModule/utilities/mappers/common.mapper";
import {NotificationEventCodes} from "@propertyManagement/domain/notifications/notificationEventCodes";
import type {IPaymentPlan} from "@propertyManagement/database/schemas/paymentPlan/paymentPlan";

/**
 * Tells the agent who made the sale that its payment plan has just gone into default (TD-B302). Callers send it only on
 * the move into default, never again while the plan stays defaulted.
 */
export function notifyPaymentPlanDefaulted(input: {
    companyId: ObjectId | string;
    plan: Pick<IPaymentPlan, "_id" | "name" | "sale">;
    soldBy: unknown;
    languageCode: string;
}): void {
    const soldBy = nestedEntityToRef(input.soldBy)?.toString();
    if (!soldBy) return;
    emitNotificationEvent(NotificationEventCodes.PAYMENT_PLAN_DEFAULTED, {
        receiverIds: [soldBy],
        payload: {
            companyId: input.companyId.toString(),
            paymentPlanId: String(input.plan._id),
            saleId: nestedEntityToRef(input.plan.sale)?.toString(),
            planName: input.plan.name,
            languageCode: input.languageCode,
        },
    });
}
