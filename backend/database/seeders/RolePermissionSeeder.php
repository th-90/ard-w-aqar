<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        /*
        |--------------------------------------------------------------------------
        | Permissions
        |--------------------------------------------------------------------------
        */

        // Sales
        $salesView = Permission::updateOrCreate(['slug' => 'sales.view'], ['name' => 'View Sales']);
        $salesCreate = Permission::updateOrCreate(['slug' => 'sales.create'], ['name' => 'Create Sales']);
        $salesUpdate = Permission::updateOrCreate(['slug' => 'sales.update'], ['name' => 'Update Sales']);
        $salesDelete = Permission::updateOrCreate(['slug' => 'sales.delete'], ['name' => 'Delete Sales']);

        // Rent Personal
        $rentPersonalView = Permission::updateOrCreate(['slug' => 'rent_personal.view'], ['name' => 'View Rent Personal']);
        $rentPersonalCreate = Permission::updateOrCreate(['slug' => 'rent_personal.create'], ['name' => 'Create Rent Personal']);
        $rentPersonalUpdate = Permission::updateOrCreate(['slug' => 'rent_personal.update'], ['name' => 'Update Rent Personal']);
        $rentPersonalDelete = Permission::updateOrCreate(['slug' => 'rent_personal.delete'], ['name' => 'Delete Rent Personal']);

        // Rent Business
        $rentBusinessView = Permission::updateOrCreate(['slug' => 'rent_business.view'], ['name' => 'View Rent Business']);
        $rentBusinessCreate = Permission::updateOrCreate(['slug' => 'rent_business.create'], ['name' => 'Create Rent Business']);
        $rentBusinessUpdate = Permission::updateOrCreate(['slug' => 'rent_business.update'], ['name' => 'Update Rent Business']);
        $rentBusinessDelete = Permission::updateOrCreate(['slug' => 'rent_business.delete'], ['name' => 'Delete Rent Business']);

        // User Management (new)
        $usersEditRole = Permission::updateOrCreate(['slug' => 'users.edit_role'], ['name' => 'Edit User Roles']);
        $usersDelete = Permission::updateOrCreate(['slug' => 'users.delete'], ['name' => 'Delete Users']);
        $usersImpersonateAdmin = Permission::updateOrCreate(['slug' => 'users.impersonate_admin'], ['name' => 'Impersonate Admins']);

        // Host verification — viewing applicant PII (national ID). Deliberately
        // NOT granted to support: they can list requests but have no ability to
        // approve/reject, so the PII serves no function for them.
        $hostVerificationsViewPii = Permission::updateOrCreate(
            ['slug' => 'host_verifications.view_pii'],
            ['name' => 'View Host Verification PII']
        );

        /*
        |--------------------------------------------------------------------------
        | Roles
        |--------------------------------------------------------------------------
        */

        $superAdmin = Role::updateOrCreate(['slug' => 'super_admin'], ['name' => 'Super Admin']);
        $admin = Role::updateOrCreate(['slug' => 'admin'], ['name' => 'Admin']);
        $support = Role::updateOrCreate(['slug' => 'support'], ['name' => 'Support']);
        $user = Role::updateOrCreate(['slug' => 'user'], ['name' => 'User']);
        $host = Role::updateOrCreate(['slug' => 'host'], ['name' => 'Host']);

        /*
        |--------------------------------------------------------------------------
        | Super Admin — Full access
        |--------------------------------------------------------------------------
        */

        $superAdmin->permissions()->sync([
            $salesView->id,
            $salesCreate->id,
            $salesUpdate->id,
            $salesDelete->id,
            $rentPersonalView->id,
            $rentPersonalCreate->id,
            $rentPersonalUpdate->id,
            $rentPersonalDelete->id,
            $rentBusinessView->id,
            $rentBusinessCreate->id,
            $rentBusinessUpdate->id,
            $rentBusinessDelete->id,
            $usersEditRole->id,
            $usersDelete->id,
            $usersImpersonateAdmin->id,
            $hostVerificationsViewPii->id,
        ]);

        /*
        |--------------------------------------------------------------------------
        | Admin — Full CRUD on listings + edit roles (not super admins) + impersonate
        |--------------------------------------------------------------------------
        */

        $admin->permissions()->sync([
            $salesView->id,
            $salesCreate->id,
            $salesUpdate->id,
            $salesDelete->id,
            $rentPersonalView->id,
            $rentPersonalCreate->id,
            $rentPersonalUpdate->id,
            $rentPersonalDelete->id,
            $rentBusinessView->id,
            $rentBusinessCreate->id,
            $rentBusinessUpdate->id,
            $rentBusinessDelete->id,
            $usersEditRole->id,
            $hostVerificationsViewPii->id,
            // NOTE: no users.delete, no users.impersonate_admin
        ]);

        /*
        |--------------------------------------------------------------------------
        | Support — View + update listings, no create/delete
        |--------------------------------------------------------------------------
        */

        $support->permissions()->sync([
            $salesView->id,
            $salesUpdate->id,
            $rentPersonalView->id,
            $rentPersonalUpdate->id,
            $rentBusinessView->id,
            $rentBusinessUpdate->id,
        ]);

        /*
        |--------------------------------------------------------------------------
        | User — View listings only (cannot create/manage them directly)
        |--------------------------------------------------------------------------
        */

        $user->permissions()->sync([
            $salesView->id,
            $rentPersonalView->id,
            $rentBusinessView->id,
        ]);

        /*
        |--------------------------------------------------------------------------
        | Host — Full CRUD on own listings (self-promoted via POST /auth/role)
        |--------------------------------------------------------------------------
        */

        $host->permissions()->sync([
            $salesView->id,
            $salesCreate->id,
            $salesUpdate->id,
            $salesDelete->id,
            $rentPersonalView->id,
            $rentPersonalCreate->id,
            $rentPersonalUpdate->id,
            $rentPersonalDelete->id,
            $rentBusinessView->id,
            $rentBusinessCreate->id,
            $rentBusinessUpdate->id,
            $rentBusinessDelete->id,
        ]);

        /*
        |--------------------------------------------------------------------------
        | Seed Users
        |--------------------------------------------------------------------------
        */

        User::updateOrCreate(
            ['email' => 'superadmin@awa.com'],
            [
                'first_name' => 'Super',
                'middle_name' => '',
                'last_name' => 'Admin',
                'phone_number' => '+962790000004',
                'country' => 'Jordan',
                'password' => Hash::make('Password123!'),
                'role_id' => $superAdmin->id,
            ]
        );

        User::updateOrCreate(
            ['email' => 'admin@awa.com'],
            [
                'first_name' => 'Admin',
                'middle_name' => '',
                'last_name' => 'User',
                'phone_number' => '+962790000001',
                'country' => 'Jordan',
                'password' => Hash::make('Password123!'),
                'role_id' => $admin->id,
            ]
        );

        User::updateOrCreate(
            ['email' => 'support@awa.com'],
            [
                'first_name' => 'Support',
                'middle_name' => '',
                'last_name' => 'User',
                'phone_number' => '+962790000002',
                'country' => 'Jordan',
                'password' => Hash::make('Password123!'),
                'role_id' => $support->id,
            ]
        );

        User::updateOrCreate(
            ['email' => 'user@awa.com'],
            [
                'first_name' => 'Regular',
                'middle_name' => '',
                'last_name' => 'User',
                'phone_number' => '+962790000003',
                'country' => 'Jordan',
                'password' => Hash::make('Password123!'),
                'role_id' => $user->id,
            ]
        );
    }
}