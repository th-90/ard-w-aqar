<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('email_verification_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('token_hash', 64)->unique();
            // dateTime, NOT timestamp: this server runs MariaDB with
            // explicit_defaults_for_timestamp=0, which silently appends
            // DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP to the
            // first TIMESTAMP column. With ON UPDATE that meant any write to
            // this row reset expires_at, quietly extending the life of an
            // already-consumed-or-expired token.
            $table->dateTime('expires_at');
            $table->timestamps();

            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('email_verification_tokens');
    }
};
