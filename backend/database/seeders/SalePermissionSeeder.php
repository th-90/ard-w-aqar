<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class SalePermissionSeeder extends Seeder
{
    public function run(): void
    {
        // Create sale permissions
        $viewPermission = Permission::firstOrCreate(
            ['slug' => 'sales.view'],
            ['name' => 'View Sales']
        );

        $createPermission = Permission::firstOrCreate(
            ['slug' => 'sales.create'],
            ['name' => 'Create Sales']
        );

        $updatePermission = Permission::firstOrCreate(
            ['slug' => 'sales.update'],
            ['name' => 'Update Sales']
        );

        $deletePermission = Permission::firstOrCreate(
            ['slug' => 'sales.delete'],
            ['name' => 'Delete Sales']
        );

        /*
        |--------------------------------------------------------------------------
        | Admin (and super_admin)
        |--------------------------------------------------------------------------
        |
        | Admin / super_admin can VIEW, CREATE, UPDATE, and DELETE sales.
        |
        */
        foreach (['admin', 'super_admin'] as $roleSlug) {
            $role = Role::where('slug', $roleSlug)->first();
            if ($role) {
                $role->permissions()->syncWithoutDetaching([
                    $viewPermission->id,
                    $createPermission->id,
                    $updatePermission->id,
                    $deletePermission->id,
                ]);
            }
        }
    }
}