<?php

use App\Http\Controllers\Api\AllMyPropertiesController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BlockController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\ConversationController;
use App\Http\Controllers\Api\EmailVerificationController;
use App\Http\Controllers\Api\FavouriteController;
use App\Http\Controllers\Api\HostVerificationController;
use App\Http\Controllers\Api\ModerationController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\ProfilePictureController;
use App\Http\Controllers\Api\PropertyPhotoController;
use App\Http\Controllers\Api\RatingController;
use App\Http\Controllers\Api\RentBusinessController;
use App\Http\Controllers\Api\RentPersonalController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SaleController;
use App\Http\Controllers\Api\SetPasswordController;
use App\Http\Controllers\Api\SocialAuthController;
use App\Http\Controllers\Api\UserProfileController;
use Illuminate\Support\Facades\Route;

// =========================================
// PUBLIC ROUTES - no authentication required
// =========================================
// Throttled (300/min) to protect public listing/rating endpoints from
// scraping + DoS, matching the rate on the authenticated group below.

Route::middleware('throttle:300,1')->group(function () {

    // Sales
    Route::get('/sales', [SaleController::class, 'index']);
    Route::get('/sales/{sale}', [SaleController::class, 'show']);

    // Rent Personal
    Route::get('/rent-personal', [RentPersonalController::class, 'index']);
    Route::get('/rent-personal/{rentPersonal}', [RentPersonalController::class, 'show']);
    Route::get('/rent-personal/{rentPersonal}/availability', [BookingController::class, 'availability']);

    // Rent Business
    Route::get('/rent-business', [RentBusinessController::class, 'index']);
    Route::get('/rent-business/{rentBusiness}', [RentBusinessController::class, 'show']);

    // Public rating reads (anyone can see reviews on a listing / host)
    Route::get('/rent-personal/{rentPersonal}/ratings', [RatingController::class, 'forListing']);
    Route::get('/users/{id}/ratings', [RatingController::class, 'forHost']);

    // Public user listings (host profile grid — no auth required)
    Route::get('/users/{id}/listings', [UserProfileController::class, 'listings']);
});

// Authentication routes
Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])
        ->middleware('throttle:register');
    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:login');

    // Password recovery. Both responses are identical whether or not the
    // email exists so this endpoint cannot be used to enumerate accounts.
    Route::post('/password/forgot', [PasswordResetController::class, 'forgot'])
        ->middleware('throttle:password-forgot');
    Route::post('/password/reset', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:password-reset');

    // ---- Provider sign-in (Google / Apple) -------------------------------
    //
    // Which providers to render. Unauthenticated on purpose: a client needs it
    // before anyone signs in, and it exposes no more than the feature flags.
    Route::get('/social/providers', [SocialAuthController::class, 'index'])
        ->middleware('throttle:60,1');

    // Browser endpoints. Both are navigations, not API calls, so they answer
    // with a 302 rather than JSON.
    Route::match(['get', 'post'], '/social/{provider}/start', [SocialAuthController::class, 'start'])
        ->middleware('throttle:social-auth-start');
    Route::match(['get', 'post'], '/social/{provider}/callback', [SocialAuthController::class, 'callback'])
        ->middleware('throttle:social-auth-callback');

    // Code -> bearer token. This is the only endpoint that mints a token from
    // a provider flow, and it is rate limited like a password login.
    Route::post('/social/exchange', [SocialAuthController::class, 'exchange'])
        ->middleware('throttle:social-auth-exchange');
});

// Browser entry point for the emailed reset link. The signed URL is validated
// here, then the user is forwarded to the web client to choose a new password.
Route::get('/auth/password/reset', [PasswordResetController::class, 'show'])
    ->middleware(['signed', 'throttle:password-reset'])
    ->name('auth.password.reset.link');

// Signed, single-use email verification link. The token is stored hashed, so
// this cannot be forged and cannot be replayed once consumed.
Route::get('/auth/email/verify/{token}', [EmailVerificationController::class, 'verify'])
    ->middleware(['signed', 'throttle:email-verification-confirm'])
    ->name('auth.email.verify');

// =========================================
// PROTECTED ROUTES - require authentication
// =========================================

Route::middleware(['auth:api', 'not-suspended', 'throttle:300,1'])->group(function () {

    // =========================================
    // Auth routes
    // =========================================
    Route::get('/auth/profile', [AuthController::class, 'profile']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile'])
        ->middleware('throttle:profile-update');
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/email/verification-link', [EmailVerificationController::class, 'sendLink'])
        ->middleware('throttle:email-verification');

    // Self-service role toggle (user <-> host). Hosts with live listings
    // cannot switch back until those listings are managed/removed. Switching
    // user -> host requires an admin-approved host verification.
    Route::post('/auth/role/toggle', [AuthController::class, 'toggleRole']);

    // =========================================
    // Host verification routes
    // =========================================
    Route::get('/host-verification', [HostVerificationController::class, 'show']);
    Route::post('/host-verification', [HostVerificationController::class, 'store'])
        ->middleware('throttle:host-verification');

    // Link / unlink a provider on the account that is already signed in. This
    // is the only path by which an existing password account gains a provider:
    // we never merge on email, so the person must prove the password first.
    // A social-only account choosing its own password. Refuses an account
    // that already has one, so it cannot become a password-change endpoint
    // that skips proving the old password.
    Route::post('/auth/password/set', SetPasswordController::class)
        ->middleware('throttle:password-set');

    // POST attaches, DELETE detaches. Kept as two distinct routes on purpose:
    // a single match() across both verbs would let a DELETE reach the link
    // handler, which is exactly the wrong direction.
    Route::post('/auth/social/{provider}/link', [SocialAuthController::class, 'link'])
        ->middleware('throttle:social-auth-manage');
    Route::delete('/auth/social/{provider}/link', [SocialAuthController::class, 'unlink'])
        ->middleware('throttle:social-auth-manage');

    // =========================================
    // Profile Picture routes
    // =========================================
    Route::post('/profile-picture', [ProfilePictureController::class, 'upload']);
    Route::delete('/profile-picture', [ProfilePictureController::class, 'destroy']);

    // =========================================
    // User Profile route (auth required)
    // =========================================
    Route::get('/users/{id}/profile', [UserProfileController::class, 'show'])
        ->middleware('throttle:profile-contact');

    // =========================================
    // All My Properties routes (combined + stats)
    // =========================================
    Route::get('/my-properties-stats', [AllMyPropertiesController::class, 'myPropertiesStats']);
    Route::get('/all-my-properties', [AllMyPropertiesController::class, 'index']);

    // =========================================
    // Sale routes
    // =========================================
    Route::get('/my-sales', [SaleController::class, 'mySales']);
    Route::post('/sales', [SaleController::class, 'store']);
    Route::put('/sales/{sale}', [SaleController::class, 'update']);
    Route::delete('/sales/{sale}', [SaleController::class, 'destroy']);

    // =========================================
    // Property Photos routes
    // =========================================
    Route::post('/photos/upload', [PropertyPhotoController::class, 'upload']);
    Route::post('/photos/{photo}/primary', [PropertyPhotoController::class, 'setPrimary']);
    Route::delete('/photos/{photo}', [PropertyPhotoController::class, 'destroy']);

    // =========================================
    // Rent Personal routes
    // =========================================
    Route::get('/my-rent-personal', [RentPersonalController::class, 'myRentals']);
    Route::post('/rent-personal', [RentPersonalController::class, 'store']);
    Route::put('/rent-personal/{rentPersonal}', [RentPersonalController::class, 'update']);
    Route::delete('/rent-personal/{rentPersonal}', [RentPersonalController::class, 'destroy']);

    // =========================================
    // Rent Business routes
    // =========================================
    Route::get('/my-rent-business', [RentBusinessController::class, 'myRentals']);
    Route::post('/rent-business', [RentBusinessController::class, 'store']);
    Route::put('/rent-business/{rentBusiness}', [RentBusinessController::class, 'update']);
    Route::delete('/rent-business/{rentBusiness}', [RentBusinessController::class, 'destroy']);

    // =========================================
    // Booking routes
    // =========================================
    Route::post('/bookings/check-availability', [BookingController::class, 'checkAvailability']);
    Route::post('/bookings', [BookingController::class, 'store']);
    Route::get('/my-bookings', [BookingController::class, 'myBookings']);
    Route::get('/host-bookings', [BookingController::class, 'hostBookings']);

    // =========================================
    // Rating routes
    // =========================================
    Route::post('/bookings/{booking}/rating', [RatingController::class, 'store']);
    Route::get('/bookings/{booking}/rating', [RatingController::class, 'forBooking']);
    Route::put('/ratings/{rating}', [RatingController::class, 'update']);
    Route::delete('/ratings/{rating}', [RatingController::class, 'destroy']);

    // =========================================
    // Favourites routes
    // =========================================
    Route::get('/favourites', [FavouriteController::class, 'index']);
    Route::post('/favourites/toggle/{type}/{id}', [FavouriteController::class, 'toggle']);
    Route::get('/favourites/check/{type}/{id}', [FavouriteController::class, 'check']);
    Route::get('/favourited-properties', [FavouriteController::class, 'favouritedProperties']);

    // =========================================
    // Chat routes (renter ↔ host)
    // =========================================
    // A thread is always anchored to a listing; the non-owner is the
    // initiator. See audits/2026-10-12-api-designer-in-app-chat-contract.md.
    Route::get('/conversations', [ConversationController::class, 'index'])
        ->middleware('throttle:chat-poll');
    Route::get('/host-conversations', [ConversationController::class, 'hostIndex'])
        ->middleware('throttle:chat-poll');

    // Registered BEFORE /conversations/{conversation} so the literal segment
    // is not captured as an id.
    Route::get('/conversations/unread-count', [ConversationController::class, 'unreadCount'])
        ->middleware('throttle:chat-poll');

    Route::post('/conversations', [ConversationController::class, 'store'])
        ->middleware('throttle:chat-start');
    Route::get('/conversations/{conversation}', [ConversationController::class, 'show'])
        ->middleware('throttle:chat-poll');
    Route::get('/conversations/{conversation}/messages', [ConversationController::class, 'messages'])
        ->middleware('throttle:chat-poll');
    Route::post('/conversations/{conversation}/messages', [ConversationController::class, 'send'])
        ->middleware('throttle:chat-send');
    Route::post('/conversations/{conversation}/read', [ConversationController::class, 'markRead']);

    // =========================================
    // Report & block routes (ROADMAP 12.8)
    // =========================================
    // A block is only available against someone you already share a
    // conversation with; a report targets a conversation, message, or user.
    Route::get('/blocks', [BlockController::class, 'index']);
    Route::post('/blocks', [BlockController::class, 'store'])
        ->middleware('throttle:chat-send');
    Route::delete('/blocks/{userId}', [BlockController::class, 'destroy']);

    Route::post('/reports', [ReportController::class, 'store'])
        ->middleware('throttle:chat-send');

    // =========================================
    // Admin routes (stricter rate limit)
    // =========================================
    Route::middleware('throttle:60,1')->group(function () {
        Route::get('/admin/all-users', [AuthController::class, 'allUsers']);
        Route::post('/admin/impersonate/{userId}', [AuthController::class, 'impersonate']);
        Route::put('/admin/users/{userId}/role', [AuthController::class, 'updateUserRole']);
        Route::delete('/admin/users/{userId}', [AuthController::class, 'deleteUser']);

        // Host verification review (approve/reject restricted to admin/super_admin)
        Route::get('/admin/host-verifications', [HostVerificationController::class, 'index']);
        Route::post('/admin/host-verifications/{id}/approve', [HostVerificationController::class, 'approve']);
        Route::post('/admin/host-verifications/{id}/reject', [HostVerificationController::class, 'reject']);

        // Chat moderation queue (read: staff; act: admin/super_admin)
        Route::get('/admin/reports', [ModerationController::class, 'index']);
        Route::post('/admin/reports/{id}/resolve', [ModerationController::class, 'resolve']);
        Route::post('/admin/users/{userId}/suspend', [ModerationController::class, 'suspend']);
        Route::delete('/admin/users/{userId}/suspend', [ModerationController::class, 'unsuspend']);
    });
});
