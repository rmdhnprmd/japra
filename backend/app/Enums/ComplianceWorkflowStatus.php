<?php

declare(strict_types=1);

namespace App\Enums;

/**
 * 4 Canonical Compliance Workflow Statuses (PRD 07 & Tech 02).
 */
enum ComplianceWorkflowStatus: string
{
    case REOPEN_REJECTED_BY_COMPLIANCE = 'REOPEN_REJECTED_BY_COMPLIANCE';
    case AWAITING_AUDITOR_SIGN_OFF = 'AWAITING_AUDITOR_SIGN_OFF';
    case APPROVED_FOR_DISBURSEMENT = 'APPROVED_FOR_DISBURSEMENT';
    case REJECTED_BY_AUDITOR = 'REJECTED_BY_AUDITOR';
}

