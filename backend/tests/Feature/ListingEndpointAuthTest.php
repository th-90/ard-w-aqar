<?php

namespace Tests\Feature;

use App\Models\RentPersonal;
use App\Models\Role;
use App\Models\Sale;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Endpoint-level coverage for the listing routes — the gap the audit's
 * characterization tests could not close. Pins:
 *
 * 1. The auth matrix: unauth → 401, view-only user → 403 even on own
 *    listings, host owner → 201/202/204, host non-owner → 403 (the IDOR
 *    case), admin → any listing.
 * 2. Owner scoping of the my-* endpoints.
 * 3. The FiltersListings contract (type filter, search, per_page/limit
 *    clamps) through the public endpoints.
 * 4. The SavesAmenities whitelist (unknown slugs ignored).
 * 5. The per_page=0 regression guard on /all-my-properties.
 */
class ListingEndpointAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);
    }

    private function user(string $roleSlug): User
    {
        return User::factory()->create([
            'role_id' => Role::where('slug', $roleSlug)->value('id'),
        ]);
    }

    private function sale(User $owner, array $overrides = []): Sale
    {
        return Sale::create(array_merge([
            'user_id' => $owner->id,
            'type' => 'apartment',
            'name' => 'Test Loft',
            'location' => 'Test City',
            'address' => '1 Test St',
            'latitude' => '40.7128',
            'longitude' => '-74.0060',
            'price' => '1500.00',
            'area' => 100,
            'bedrooms' => 2,
            'bathrooms' => '1.5',
            'floors' => 1,
            'apartments' => 1,
        ], $overrides));
    }

    private function personalRental(User $owner, array $overrides = []): RentPersonal
    {
        return RentPersonal::create(array_merge([
            'user_id' => $owner->id,
            'rental_duration' => 'long_term',
            'type' => 'apartment',
            'name' => 'Test Flat',
            'location' => 'Test City',
            'address' => '2 Test St',
            'latitude' => '51.5074',
            'longitude' => '-0.1278',
            'price' => '900.00',
            'area' => 80,
            'bedrooms' => 2,
            'bathrooms' => '1.5',
            'roommates' => 1,
        ], $overrides));
    }

    // ---------------------------------------------------------------- auth matrix

    public function test_unauthenticated_requests_are_rejected(): void
    {
        $sale = $this->sale($this->user('host'));

        $this->postJson('/api/sales', [])->assertUnauthorized();
        $this->putJson("/api/sales/{$sale->id}", [])->assertUnauthorized();
        $this->deleteJson("/api/sales/{$sale->id}")->assertUnauthorized();
        $this->getJson('/api/my-sales')->assertUnauthorized();
        $this->getJson('/api/all-my-properties')->assertUnauthorized();
    }

    public function test_view_only_user_cannot_create_update_or_delete_even_own_listings(): void
    {
        $viewer = $this->user('user');
        $sale = $this->sale($viewer); // owns it, but the role has no manage permissions

        $this->actingAs($viewer, 'api')->postJson('/api/sales', [
            'type' => 'apartment', 'name' => 'X', 'price' => 1, 'area' => 1, 'address' => '1 Test St',
        ])->assertForbidden();

        $this->actingAs($viewer, 'api')->putJson("/api/sales/{$sale->id}", [
            'name' => 'Renamed',
        ])->assertForbidden();

        $this->actingAs($viewer, 'api')->deleteJson("/api/sales/{$sale->id}")->assertForbidden();

        $this->assertDatabaseHas('sales', ['id' => $sale->id]);
    }

    public function test_host_can_create_own_sale(): void
    {
        $host = $this->user('host');

        $response = $this->actingAs($host, 'api')->postJson('/api/sales', [
            'type' => 'apartment',
            'name' => 'Skyline Loft',
            'location' => 'New York',
            'address' => '1 Main St',
            'price' => '1500.50',
            'area' => 120,
            'bedrooms' => 3,
            'bathrooms' => '2.5',
            'floors' => 2,
            'apartments' => 4,
        ]);

        $response->assertCreated();
        $response->assertJsonPath('data.user_id', $host->id);
        $this->assertDatabaseHas('sales', ['name' => 'Skyline Loft', 'user_id' => $host->id]);
    }

    public function test_host_cannot_modify_another_hosts_sale(): void
    {
        $owner = $this->user('host');
        $intruder = $this->user('host');
        $sale = $this->sale($owner);

        $this->actingAs($intruder, 'api')->putJson("/api/sales/{$sale->id}", [
            'name' => 'Hijacked',
        ])->assertForbidden();

        $this->actingAs($intruder, 'api')->deleteJson("/api/sales/{$sale->id}")->assertForbidden();

        $this->assertDatabaseHas('sales', ['id' => $sale->id, 'name' => 'Test Loft']);
    }

    public function test_host_can_update_and_delete_own_sale(): void
    {
        $host = $this->user('host');
        $sale = $this->sale($host);

        $this->actingAs($host, 'api')->putJson("/api/sales/{$sale->id}", [
            'name' => 'Renamed Loft',
        ])->assertStatus(202);

        $this->assertDatabaseHas('sales', ['id' => $sale->id, 'name' => 'Renamed Loft']);

        $this->actingAs($host, 'api')->deleteJson("/api/sales/{$sale->id}")->assertNoContent();

        $this->assertDatabaseMissing('sales', ['id' => $sale->id]);
    }

    public function test_admin_can_modify_any_sale(): void
    {
        $owner = $this->user('host');
        $admin = $this->user('admin');
        $sale = $this->sale($owner);

        $this->actingAs($admin, 'api')->putJson("/api/sales/{$sale->id}", [
            'name' => 'Admin Renamed',
        ])->assertStatus(202);

        $this->actingAs($admin, 'api')->deleteJson("/api/sales/{$sale->id}")->assertNoContent();
    }

    public function test_rental_types_enforce_the_same_ownership_matrix(): void
    {
        $owner = $this->user('host');
        $intruder = $this->user('host');
        $rental = $this->personalRental($owner);

        // Non-owner cannot update or delete a personal rental.
        $this->actingAs($intruder, 'api')->putJson("/api/rent-personal/{$rental->id}", [
            'name' => 'Hijacked',
        ])->assertForbidden();
        $this->actingAs($intruder, 'api')->deleteJson("/api/rent-personal/{$rental->id}")->assertForbidden();

        // Owner can.
        $this->actingAs($owner, 'api')->putJson("/api/rent-personal/{$rental->id}", [
            'name' => 'Renamed Flat',
        ])->assertStatus(202);
        $this->actingAs($owner, 'api')->deleteJson("/api/rent-personal/{$rental->id}")->assertNoContent();
    }

    // ------------------------------------------------------------ owner scoping

    public function test_my_sales_are_scoped_to_the_owner(): void
    {
        $hostA = $this->user('host');
        $hostB = $this->user('host');
        $this->sale($hostA, ['name' => 'A Loft']);
        $this->sale($hostB, ['name' => 'B Loft']);

        $response = $this->actingAs($hostA, 'api')->getJson('/api/my-sales');

        $response->assertOk();
        $response->assertJsonCount(1, 'data');
        $response->assertJsonPath('data.0.name', 'A Loft');
    }

    public function test_all_my_properties_combines_only_own_listings_and_clamps_per_page(): void
    {
        $host = $this->user('host');
        $other = $this->user('host');
        $this->sale($host, ['name' => 'My Sale']);
        $this->personalRental($host, ['name' => 'My Flat']);
        $this->sale($other, ['name' => 'Their Sale']);

        $response = $this->actingAs($host, 'api')->getJson('/api/all-my-properties');

        $response->assertOk();
        $response->assertJsonCount(2, 'data');
        $response->assertJsonPath('meta.total', 2);
        $names = collect($response->json('data'))->pluck('name')->sort()->values();
        $this->assertSame(['My Flat', 'My Sale'], $names->all());

        // Regression guard: per_page=0 used to 500 (DivisionByZeroError).
        $this->actingAs($host, 'api')->getJson('/api/all-my-properties?per_page=0')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 1);
    }

    // ------------------------------------------------- FiltersListings contract

    public function test_public_listing_filters_search_and_clamps(): void
    {
        $host = $this->user('host');
        $this->sale($host, ['type' => 'apartment', 'name' => 'Alpha Loft', 'location' => 'Rivertown']);
        $this->sale($host, ['type' => 'land', 'name' => 'Beta Field', 'location' => 'Hillcrest']);

        // Filter by type.
        $this->getJson('/api/sales?type=apartment')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Alpha Loft');

        // Search by name.
        $this->getJson('/api/sales?search=Field')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Beta Field');

        // per_page=0 is clamped to 1, not a 500.
        $this->getJson('/api/sales?per_page=0')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 1);

        // Out-of-range limit is clamped to 1 (limit=0 is skipped by has(),
        // falling through to pagination — safe, just not the clamp path).
        $this->getJson('/api/sales?limit=-5')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    // ------------------------------------------------- SavesAmenities whitelist

    public function test_amenity_whitelist_ignores_unknown_slugs(): void
    {
        $host = $this->user('host');

        $response = $this->actingAs($host, 'api')->postJson('/api/rent-personal', [
            'name' => 'Whitelisted Flat',
            'price' => '900.00',
            'area' => 80,
            'amenities' => [
                'wifi' => true,
                'hottub' => true, // not in the whitelist — must be ignored
            ],
        ]);

        $response->assertCreated();

        $rental = RentPersonal::where('name', 'Whitelisted Flat')->first();
        $this->assertNotNull($rental);
        $this->assertDatabaseHas('property_amenities', [
            'amenityable_type' => RentPersonal::class,
            'amenityable_id' => $rental->id,
            'slug' => 'wifi',
            'is_available' => 1,
        ]);
        $this->assertDatabaseMissing('property_amenities', ['slug' => 'hottub']);
    }
}