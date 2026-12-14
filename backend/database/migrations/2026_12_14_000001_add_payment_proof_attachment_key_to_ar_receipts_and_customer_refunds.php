<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ar_receipts', function (Blueprint $table): void {
            $table->string('payment_proof_attachment_key', 255)->nullable()->after('transfer_reference');
        });

        Schema::table('customer_refunds', function (Blueprint $table): void {
            $table->string('payment_proof_attachment_key', 255)->nullable()->after('transfer_reference');
        });
    }

    public function down(): void
    {
        Schema::table('ar_receipts', function (Blueprint $table): void {
            $table->dropColumn('payment_proof_attachment_key');
        });

        Schema::table('customer_refunds', function (Blueprint $table): void {
            $table->dropColumn('payment_proof_attachment_key');
        });
    }
};
