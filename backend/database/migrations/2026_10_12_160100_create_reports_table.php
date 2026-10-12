<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Abuse reports for in-app chat (ROADMAP 12.8).
     *
     * reportable_id is a plain unsigned big integer (morph target, no FK) so a
     * report survives deletion of the thing it describes — retention is a
     * security control (security-expert Finding 3/8). snapshot_body captures
     * the reported message text at report time so the evidence survives a
     * cascade delete of the message.
     */
    public function up(): void
    {
        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('reporter_id')->constrained('users')->cascadeOnDelete();
            $table->string('reportable_type', 191);
            $table->unsignedBigInteger('reportable_id');
            $table->string('reason'); // spam | harassment | fraud_or_scam | inappropriate_content | other
            $table->text('details')->nullable();
            // Snapshot of the reported message body at report time (evidence
            // that survives the message being hidden or hard-deleted).
            $table->text('snapshot_body')->nullable();
            $table->string('status')->default('open'); // open | dismissed | actioned
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('resolution_note')->nullable();
            $table->timestamps();

            $table->index(['reportable_type', 'reportable_id']);
            $table->index(['status', 'created_at']); // queue ordering
            $table->index(['reporter_id', 'reportable_type', 'reportable_id']); // duplicate check
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reports');
    }
};
