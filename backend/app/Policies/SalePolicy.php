<?php

namespace App\Policies;

use App\Models\Sale;
use App\Models\User;

class SalePolicy
{
    /**
     * Determine whether the user can view any sales.
     */
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('sales.view');
    }

    /**
     * Determine whether the user can view a specific sale.
     */
    public function view(User $user, Sale $sale): bool
    {
        // Admin can view all sales
        if ($user->role->slug === 'admin' && $user->hasPermission('sales.view')) {
            return true;
        }

        // Support can view all sales
        if ($user->role->slug === 'support' && $user->hasPermission('sales.view')) {
            return true;
        }

        // Users can view their own sales
        return $user->id === $sale->user_id;
    }

    /**
     * Determine whether the user can create sales.
     */
    public function create(User $user): bool
    {
        return $user->hasPermission('sales.create');
    }

    /**
     * Determine whether the user can update a specific sale.
     */
    public function update(User $user, Sale $sale): bool
    {
        // Support can update any sale
        if ($user->role->slug === 'support' && $user->hasPermission('sales.update')) {
            return true;
        }

        // Admin can update all sales
        if ($user->role->slug === 'admin' && $user->hasPermission('sales.update')) {
            return true;
        }

        // Users can update their own sales
        return $user->id === $sale->user_id && $user->hasPermission('sales.update');
    }

    /**
     * Determine whether the user can delete a specific sale.
     */
    public function delete(User $user, Sale $sale): bool
    {
        // Admin can delete all sales
        if ($user->role->slug === 'admin' && $user->hasPermission('sales.delete')) {
            return true;
        }

        // Users can delete their own sales
        return $user->id === $sale->user_id && $user->hasPermission('sales.delete');
    }
}