<?php

declare(strict_types=1);

namespace App\Data;

use App\Enums\PeriodLockErrorCode;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use JsonSerializable;

/**
 * Canonical 8-attribute Structured Block Payload (SSOT: PRD 07 & Tech 02).
 */
final readonly class StructuredBlockPayload implements JsonSerializable
{
    /**
     * @param  list<string>|null  $nextStepActorCandidates
     * @param  array{mode: 'NONE'|'SINGLE_OWNER_ALLOWED'|'AUDITOR_SIGN_OFF_REQUIRED'|'HARD_CAP_EXCEEDED', can_override: bool, requires_pin_and_reason: bool, notifies_auditor_email: bool}  $overridePolicy
     * @param  array<string, mixed>|null  $auditMetadata
     */
    public function __construct(
        public RuleCode|SecurityErrorCode|PeriodLockErrorCode $ruleCode,
        public string $responseCategory,
        public string $i18nKey,
        public string $userMessage,
        public string $nextStepActor = 'NONE',
        public ?array $nextStepActorCandidates = null,
        public array $overridePolicy = [
            'mode' => 'NONE',
            'can_override' => false,
            'requires_pin_and_reason' => false,
            'notifies_auditor_email' => false,
        ],
        public ?array $auditMetadata = null,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'rule_code' => $this->ruleCode->value,
            'response_category' => $this->responseCategory,
            'i18n_key' => $this->i18nKey,
            'user_message' => $this->userMessage,
            'next_step_actor' => $this->nextStepActor,
            'next_step_actor_candidates' => $this->nextStepActorCandidates,
            'override_policy' => $this->overridePolicy,
            'audit_metadata' => $this->auditMetadata,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function jsonSerialize(): array
    {
        return $this->toArray();
    }
}

