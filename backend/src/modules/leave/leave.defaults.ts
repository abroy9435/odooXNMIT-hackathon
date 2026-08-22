import { LeaveCode } from '@prisma/client';

/**
 * Seeded for every company at signup. Day counts come from the wireframe's
 * balance cards: 24 days paid, 07 days sick.
 */
export const DEFAULT_LEAVE_TYPES = [
  {
    code: LeaveCode.PAID,
    name: 'Paid Time Off',
    isPaid: true,
    requiresAttachment: false,
    defaultAllocationDays: 24,
  },
  {
    code: LeaveCode.SICK,
    name: 'Sick Leave',
    isPaid: true,
    // The certificate is optional, so this stays false — it marks the type as
    // *accepting* an attachment, and the UI shows the upload row accordingly.
    requiresAttachment: false,
    defaultAllocationDays: 7,
  },
  {
    code: LeaveCode.UNPAID,
    name: 'Unpaid Leave',
    isPaid: false,
    requiresAttachment: false,
    /** Null means unlimited — unpaid leave has no ceiling, it just costs pay. */
    defaultAllocationDays: null,
  },
] as const;

/** Leave types that may carry a supporting document. */
export const ATTACHMENT_ENABLED_CODES: LeaveCode[] = [LeaveCode.SICK];
