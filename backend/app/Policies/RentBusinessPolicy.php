<?php

namespace App\Policies;

use App\Models\RentBusiness;
use App\Models\User;

class RentBusinessPolicy
{
    /**
     * Determine whether the user can view any business rentals.
     */
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('rent_business.view');
    }

    /**
     * Determine whether the user can view a specific business rental.
     */
    public function view(User $user, RentBusiness $rentBusiness): bool
    {
        // Admin can view all
        if ($user->role->slug === 'admin' && $user->hasPermission('rent_business.view')) {
            return true;
        }

        // Support can view all
        if ($user->role->slug === 'support' && $user->hasPermission('rent_business.view')) {
            return true;
        }

        // Users can view their own
        return $user->id === $rentBusiness->user_id;
    }

    /**
     * Determine whether the user can create business rentals.
     */
    public function create(User $user): bool
    {
        return $user->hasPermission('rent_business.create');
    }

    /**
     * Determine whether the user can update a specific business rental.
     */
    public function update(User $user, RentBusiness $rentBusiness): bool
    {
        // Support can update any
        if ($user->role->slug === 'support' && $user->hasPermission('rent_business.update')) {
            return true;
        }

        // Admin can update all
        if ($user->role->slug === 'admin' && $user->hasPermission('rent_business.update')) {
            return true;
        }

        // Users can update their own
        return $user->id === $rentBusiness->user_id && $user->hasPermission('rent_business.update');
    }

    /**
     * Determine whether the user can delete a specific business rental.
     */
    public function delete(User $user, RentBusiness $rentBusiness): bool
    {
        // Admin can delete all
        if ($user->role->slug === 'admin' && $user->hasPermission('rent_business.delete')) {
            return true;
        }

        // Users can delete their own
        return $user->id === $rentBusiness->user_id && $user->hasPermission('rent_business.delete');
    }
}