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
        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->enum('type', ['apartment', 'building', 'land'])->default('apartment');
            $table->string('name')->nullable();
            $table->string('location')->nullable();
            $table->decimal('price', 10, 2)->nullable();
            $table->unsignedInteger('area')->nullable();
            $table->tinyInteger('bedrooms')->default(1)->nullable();
            $table->decimal('bathrooms', 2, 1)->nullable();
            $table->unsignedInteger('floors')->nullable();
            $table->unsignedInteger('apartments')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales');
    }
};
