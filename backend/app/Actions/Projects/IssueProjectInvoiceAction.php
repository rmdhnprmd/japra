<?php

declare(strict_types=1);

namespace App\Actions\Projects;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Project;
use App\Models\ProjectMilestone;
use App\Models\ProjectTimesheet;
use App\Models\ProjectTimesheetEntry;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Projects\ProjectAccessService;
use App\Services\Projects\ProjectSerializer;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Issues commercial Sales Invoices for approved Project Milestones and posts balanced AR/Project Revenue GL entries.
 * Strictly blocked for Project Staff & non-invoice-permitted users (PRD 24 & PRD 18).
 */
final class IssueProjectInvoiceAction
{
    public function __construct(
        private readonly ProjectAccessService $access,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly ProjectSerializer $serializer,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, sales_invoice: array<string, mixed>, journal_entry_id: string, milestone: array<string, mixed>, project_status: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Project $project,
        ProjectMilestone $milestone,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        // Anti-Self-Action: requester of milestone billing cannot issue commercial invoice
        $isTrialTa = $actor->isTenantAdmin() && $tenant->status === 'TRIAL';
        if ($milestone->billing_requested_by === $actor->id && ! $isTrialTa) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard((string) $milestone->billing_requested_by, $actor->id),
            ];
        }

        if ($milestone->status !== 'APPROVED' || $milestone->sales_invoice_id !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'MILESTONE_NOT_APPROVED_FOR_INVOICING',
                'message' => "Milestone {$milestone->milestone_code} must be APPROVED (and not already invoiced) before issuing an invoice.",
            ];
        }

        $customerId = isset($data['customer_id']) && trim((string) $data['customer_id']) !== ''
            ? trim((string) $data['customer_id'])
            : $project->customer_id;

        if (! is_string($customerId) || $customerId === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CUSTOMER_REQUIRED',
                'message' => 'Select a customer on the project or invoice payload before issuing a Sales Invoice.',
            ];
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
        }

        $invoiceDate = (string) ($data['invoice_date'] ?? now()->toDateString());
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$invoiceDate])) {
            return $periodBlock;
        }

        $validIdempotencyKey = $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;
        $subtotal = round((float) $milestone->billing_amount, 4);
        $taxRate = array_key_exists('tax_rate', $data) && $data['tax_rate'] !== null
            ? round((float) $data['tax_rate'], 4)
            : 0.0;
        $taxTotal = round($subtotal * $taxRate, 4);
        $grandTotal = round($subtotal + $taxTotal, 4);
        $dueDate = (string) ($data['due_date'] ?? Carbon::parse($invoiceDate)->addDays($customer->payment_terms_days ?: 30)->toDateString());

        try {
            $result = DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $project,
                $milestone,
                $customer,
                $data,
                $invoiceDate,
                $dueDate,
                $subtotal,
                $taxRate,
                $taxTotal,
                $grandTotal,
                $validIdempotencyKey,
                $ipAddress,
            ): array {
                /** @var ProjectMilestone $lockedMs */
                $lockedMs = ProjectMilestone::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($milestone->id);
                if ($lockedMs->status !== 'APPROVED' || $lockedMs->sales_invoice_id !== null) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'MILESTONE_ALREADY_INVOICED',
                        'message' => 'Milestone has already been invoiced or changed state.',
                    ];
                }

                $invoice = SalesInvoice::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'sales_order_id' => $project->sales_order_id,
                    'delivery_order_id' => null,
                    'customer_id' => $customer->id,
                    'invoice_number' => $this->numberGenerator->next($tenant->id, 'sales_invoices', 'invoice_number', 'INV'),
                    'tax_invoice_no' => $data['tax_invoice_no'] ?? null,
                    'status' => 'ISSUED',
                    'total_amount' => number_format($grandTotal, 4, '.', ''),
                    'paid_amount' => '0.0000',
                    'credited_amount' => '0.0000',
                    'due_date' => $dueDate,
                    'notes' => $data['notes'] ?? "Project {$project->project_code} · Milestone {$lockedMs->milestone_code}",
                    'project_id' => $project->id,
                    'idempotency_key' => $validIdempotencyKey,
                    'created_by' => $actor->id,
                    'is_sample_data' => false,
                ]);

                SalesInvoiceLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'sales_invoice_id' => $invoice->id,
                    'sales_order_line_id' => null,
                    'product_id' => null,
                    'description' => "{$project->project_code} · {$lockedMs->milestone_code} — {$lockedMs->title}",
                    'qty' => '1.0000',
                    'unit_price' => number_format($subtotal, 4, '.', ''),
                    'tax_rate' => number_format($taxRate, 4, '.', ''),
                    'line_total' => number_format($grandTotal, 4, '.', ''),
                    'is_sample_data' => false,
                ]);

                $glLines = [
                    ['coa_code' => SystemCoaCatalog::AR, 'debit' => $grandTotal, 'memo' => "Project AR {$invoice->invoice_number} ({$project->project_code})"],
                    ['coa_code' => SystemCoaCatalog::PROJECT_REVENUE, 'credit' => $subtotal, 'memo' => "Project Revenue {$project->project_code} · {$lockedMs->milestone_code}"],
                ];
                if ($taxTotal >= 0.0001) {
                    $glLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'credit' => $taxTotal, 'memo' => "VAT output {$invoice->invoice_number}"];
                }

                $journal = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'PROJECT_INVOICE',
                    sourceId: $invoice->id,
                    description: "Project Invoice {$invoice->invoice_number} ({$project->project_code} · {$lockedMs->milestone_code})",
                    lines: $glLines,
                    postingDate: Carbon::parse($invoiceDate),
                    defaultProjectId: $project->id,
                );

                $now = now();
                $lockedMs->forceFill([
                    'status' => 'INVOICED',
                    'sales_invoice_id' => $invoice->id,
                    'invoiced_by' => $actor->id,
                    'invoiced_at' => $now,
                ])->save();

                // Mark linked approved billable timesheet entries as BILLED
                $affectedTimesheetIds = ProjectTimesheetEntry::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('milestone_id', $lockedMs->id)
                    ->where('is_billable', true)
                    ->where('status', 'APPROVED')
                    ->pluck('timesheet_id')
                    ->unique()
                    ->values()
                    ->all();

                ProjectTimesheetEntry::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('milestone_id', $lockedMs->id)
                    ->where('is_billable', true)
                    ->where('status', 'APPROVED')
                    ->update([
                        'status' => 'BILLED',
                        'sales_invoice_id' => $invoice->id,
                        'updated_at' => $now,
                    ]);

                if ($affectedTimesheetIds !== []) {
                    foreach ($affectedTimesheetIds as $tsId) {
                        $stillUnbilled = ProjectTimesheetEntry::query()
                            ->where('tenant_id', $tenant->id)
                            ->where('timesheet_id', $tsId)
                            ->where('is_billable', true)
                            ->where('status', '!=', 'BILLED')
                            ->exists();

                        if (! $stillUnbilled) {
                            ProjectTimesheet::query()
                                ->where('tenant_id', $tenant->id)
                                ->where('id', $tsId)
                                ->where('status', 'APPROVED')
                                ->update([
                                    'status' => 'BILLED',
                                    'sales_invoice_id' => $invoice->id,
                                    'updated_at' => $now,
                                ]);
                        }
                    }
                }

                if ($project->status !== 'CLOSED') {
                    $project->forceFill(['status' => 'INVOICED'])->save();
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'PROJECT_MILESTONE_INVOICED',
                    targetType: 'project_milestone',
                    targetId: $lockedMs->id,
                    auditMetadata: [
                        'project_code' => $project->project_code,
                        'milestone_code' => $lockedMs->milestone_code,
                        'sales_invoice_id' => $invoice->id,
                        'invoice_number' => $invoice->invoice_number,
                        'journal_entry_id' => $journal->id,
                        'total_amount' => $grandTotal,
                    ],
                    ipAddress: $ipAddress,
                );

                $lockedMs->load(['approvalItem', 'approvalItem.branch:id,timezone', 'salesInvoice', 'deliverableUploader', 'billingRequester', 'approver', 'invoicer']);

                return [
                    'ok' => true,
                    'sales_invoice' => [
                        'id' => $invoice->id,
                        'invoice_number' => $invoice->invoice_number,
                        'customer_id' => $invoice->customer_id,
                        'customer_name' => $customer->name,
                        'status' => $invoice->status,
                        'total_amount' => (float) $invoice->total_amount,
                        'due_date' => $invoice->due_date?->toDateString(),
                        'created_by' => $invoice->created_by,
                    ],
                    'journal_entry_id' => $journal->id,
                    'milestone' => $this->serializer->serializeMilestone($lockedMs),
                    'project_status' => $project->status,
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }
}
