<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

final readonly class DocumentResponsibilityResult
{
    /**
     * @param  list<string>  $roleLabels
     * @param  list<array{id: string, full_name: string, role_label: string, avatar_data_url: ?string}>  $eligibleUsers
     * @param  list<string>  $eligibleUserIds
     */
    public function __construct(
        public string $actionLabel,
        public array $roleLabels,
        public array $eligibleUsers,
        public array $eligibleUserIds,
        public int $totalEligibleCount,
        public bool $isViewerEligible,
        public bool $sodRestricted,
    ) {}

    /**
     * Serializes to the additive DocumentTraceResponsibilityDto shape.
     *
     * @return array{
     *   action_label: string,
     *   role_labels: list<string>,
     *   eligible_users: list<array{id: string, full_name: string, role_label: string, avatar_data_url: ?string}>,
     *   total_eligible_count: int,
     *   is_viewer_eligible: bool,
     *   sod_restricted: bool
     * }
     */
    public function toArray(): array
    {
        return [
            'action_label' => $this->actionLabel,
            'role_labels' => $this->roleLabels,
            'eligible_users' => $this->eligibleUsers,
            'total_eligible_count' => $this->totalEligibleCount,
            'is_viewer_eligible' => $this->isViewerEligible,
            'sod_restricted' => $this->sodRestricted,
        ];
    }
}
