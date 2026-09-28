<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();

            // Relationships
            $table->foreignId('rent_personal_id')
                ->constrained('rent_personals')
                ->onDelete('cascade');
            $table->foreignId('renter_id')
                ->constrained('users')
                ->onDelete('cascade');
            $table->foreignId('host_id')
                ->constrained('users')
                ->onDelete('cascade');

            // Dates
            $table->date('check_in');
            $table->date('check_out');
            $table->unsignedInteger('nights');

            // Financials (using decimals for accuracy)
            $table->decimal('nightly_rate', 10, 2);
            $table->decimal('subtotal', 10, 2);
            $table->decimal('commission', 10, 2);
            $table->decimal('host_payout', 10, 2);
            $table->decimal('total_paid', 10, 2);

            // Status
            $table->enum('status', ['pending', 'confirmed', 'cancelled', 'completed'])
                ->default('pending');

            // Reserved for future real payment integration
            $table->string('payment_intent_id')->nullable();
            $table->string('payment_method')->nullable(); // e.g. 'stripe', 'hyperpay', 'mock'
            $table->string('payment_reference')->nullable(); // provider's transaction ID

            // Optional
            $table->text('notes')->nullable();

            $table->timestamps();

            // Indexes for common queries
            $table->index(['rent_personal_id', 'status']);
            $table->index(['renter_id', 'status']);
            $table->index(['host_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('bookings');
    }
};
