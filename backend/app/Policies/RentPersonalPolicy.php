<?php

namespace App\Policies;

use App\Models\RentPersonal;
use App\Models\User;

class RentPersonalPolicy
{
    /**
     * Determine whether the user can view any personal rentals.
     */
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('rent_personal.view');
    }

    /**
     * Determine whether the user can view a specific personal rental.
     */
    public function view(User $user, RentPersonal $rentPersonal): bool
    {
        // Admin can view all
        if ($user->role->slug === 'admin' && $user->hasPermission('rent_personal.view')) {
            return true;
        }

        // Support can view all
        if ($user->role->slug === 'support' && $user->hasPermission('rent_personal.view')) {
            return true;
        }

        // Users can view their own
        return $user->id === $rentPersonal->user_id;
    }

    /**
     * Determine whether the user can create personal rentals.
     */
    public function create(User $user): bool
    {
        return $user->hasPermission('rent_personal.create');
    }

    /**
     * Determine whether the user can update a specific personal rental.
     */
    public function update(User $user, RentPersonal $rentPersonal): bool
    {
        // Support can update any
        if ($user->role->slug === 'support' && $user->hasPermission('rent_personal.update')) {
            return true;
        }

        // Admin can update all
        if ($user->role->slug === 'admin' && $user->hasPermission('rent_personal.update')) {
            return true;
        }

        // Users can update their own
        return $user->id === $rentPersonal->user_id && $user->hasPermission('rent_personal.update');
    }

    /**
     * Determine whether the user can delete a specific personal rental.
     */
    public function delete(User $user, RentPersonal $rentPersonal): bool
    {
        // Admin can delete all
        if ($user->role->slug === 'admin' && $user->hasPermission('rent_personal.delete')) {
            return true;
        }

        // Users can delete their own
        return $user->id === $rentPersonal->user_id && $user->hasPermission('rent_personal.delete');
    }
}