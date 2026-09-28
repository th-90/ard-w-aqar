<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Promote every account that already owns at least one listing to the
     * host role. This is the data-fix for pre-role-era demo accounts: a user
     * who has already listed properties is (and always was) a host.
     *
     * The host role (slug 'host') must exist — created/kept in sync by
     * RolePermissionSeeder. We resolve it by slug, never a hardcoded id.
     * We only match accounts whose role is the base 'user' slug, so
     * admin/support/super_admin accounts are never downgraded or moved.
     */
    public function up(): void
    {
        $hostRoleId = DB::table('roles')->where('slug', 'host')->value('id');
        $userRoleId = DB::table('roles')->where('slug', 'user')->value('id');

        if ($hostRoleId === null || $userRoleId === null) {
            return; // role rows not present yet; seeder owns this later
        }

        foreach (['sales', 'rent_personals', 'rent_businesses'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            $ownerIds = DB::table($tableName)->whereNotNull('user_id')->distinct()->pluck('user_id');
            foreach ($ownerIds as $ownerId) {
                DB::table('users')
                    ->where('id', $ownerId)
                    // Only accounts that are still the base 'user' role.
                    ->where('role_id', $userRoleId)
                    ->update(['role_id' => $hostRoleId]);
            }
        }
    }

    /**
     * Reverse: no-op. Owners are intentionally kept as hosts on rollback so
     * their existing listings are never orphaned (they own them and must be
     * able to keep managing them). Re-running the seeder is the safe path.
     */
    public function down(): void
    {
        // Intentionally empty.
    }
};
