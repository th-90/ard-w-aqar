<?php

namespace Database\Seeders\Concerns;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Promotes every account that already owns at least one listing to the host
 * role. Kept in one place so every listing-creating seeder (DemoSeeder,
 * ExtraUsersSeeder) converges on the same invariant: whoever lists property
 * is a host.
 *
 * Resolves both roles by slug (never a hardcoded id) and only moves accounts
 * that still hold the base 'user' role, so admin/support/super_admin accounts
 * are never downgraded or relocated.
 */
trait PromotesListingOwnersToHost
{
    protected function promoteListingOwnersToHost(): void
    {
        $hostRoleId = DB::table('roles')->where('slug', 'host')->value('id');
        $userRoleId = DB::table('roles')->where('slug', 'user')->value('id');

        if ($hostRoleId === null || $userRoleId === null) {
            return; // role rows not present yet — RolePermissionSeeder owns them
        }

        foreach (['sales', 'rent_personals', 'rent_businesses'] as $tableName) {
            if (!Schema::hasTable($tableName)) {
                continue;
            }

            $ownerIds = DB::table($tableName)->whereNotNull('user_id')->distinct()->pluck('user_id');
            foreach ($ownerIds as $ownerId) {
                DB::table('users')
                    ->where('id', $ownerId)
                    // Only accounts still on the base 'user' role.
                    ->where('role_id', $userRoleId)
                    ->update(['role_id' => $hostRoleId]);
            }
        }
    }
}
