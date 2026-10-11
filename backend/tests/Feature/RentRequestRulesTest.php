<?php

namespace Tests\Feature;

use App\Http\Requests\StoreRentBusinessRequest;
use App\Http\Requests\StoreRentPersonalRequest;
use App\Http\Requests\UpdateRentBusinessRequest;
use App\Http\Requests\UpdateRentPersonalRequest;
use App\Rules\WholeOrHalf;
use App\Rules\YouTubeUrl;
use Tests\TestCase;

/**
 * Guards the business-rental FormRequests, which inherit their rules from the
 * personal-rental ones. Two layers:
 *
 * 1. The base (personal) rules are pinned to their exact pre-consolidation
 *    values, so drift in the base class cannot pass silently.
 * 2. The business classes are asserted to differ from the personal ones only
 *    in the documented ways (store: bedrooms/roommates numeric vs integer and
 *    the two coordinate messages; update: identical).
 */
class RentRequestRulesTest extends TestCase
{
    public function test_personal_store_rules_are_pinned(): void
    {
        $this->assertEquals([
            "rental_duration" => ["nullable", "string", "in:short_term,long_term"],
            "name" => ["required", "string", "max:250"],
            "location" => ["nullable", "string", "max:250"],
            "address" => ["nullable", "string", "max:500"],
            "latitude" => ["nullable", "numeric", "between:-90,90"],
            "longitude" => ["nullable", "numeric", "between:-180,180"],
            "price" => ["required", "numeric", "min:0", "max:99999999.99"],
            "area" => ["required", "numeric", "min:0", "max:4294967295"],
            "bedrooms" => ["nullable", "integer", "between:1,127"],
            "bathrooms" => ["nullable", "numeric", "between:1,9.9", new WholeOrHalf],
            "roommates" => ["nullable", "integer", "min:0", "max:9999"],
            "video_url" => ["nullable", "url", "max:500", new YouTubeUrl],
            "amenities" => ["nullable", "array"],
            "amenities.*" => ["boolean"],
        ], (new StoreRentPersonalRequest())->rules());
    }

    public function test_personal_update_rules_are_pinned(): void
    {
        $this->assertEquals([
            "rental_duration" => ["nullable", "string", "in:short_term,long_term"],
            "name" => ["sometimes", "required", "string", "max:250"],
            "location" => ["nullable", "string", "max:250"],
            "address" => ["nullable", "string", "max:500"],
            "latitude" => ["nullable", "numeric", "between:-90,90"],
            "longitude" => ["nullable", "numeric", "between:-180,180"],
            "price" => ["sometimes", "required", "numeric", "min:0", "max:99999999.99"],
            "area" => ["sometimes", "required", "numeric", "min:0", "max:4294967295"],
            "bedrooms" => ["nullable", "numeric", "between:1,127"],
            "bathrooms" => ["nullable", "numeric", "between:1,9.9", new WholeOrHalf],
            "roommates" => ["nullable", "numeric", "min:0", "max:9999"],
            "video_url" => ["nullable", "url", "max:500", new YouTubeUrl],
            "amenities" => ["nullable", "array"],
            "amenities.*" => ["boolean"],
        ], (new UpdateRentPersonalRequest())->rules());
    }

    public function test_business_update_validates_identically_to_personal_update(): void
    {
        $this->assertEquals(
            (new UpdateRentPersonalRequest())->rules(),
            (new UpdateRentBusinessRequest())->rules()
        );

        $this->assertEquals(
            (new UpdateRentPersonalRequest())->messages(),
            (new UpdateRentBusinessRequest())->messages()
        );
    }

    public function test_business_store_differs_from_personal_only_in_bedrooms_and_roommates(): void
    {
        $personal = (new StoreRentPersonalRequest())->rules();
        $business = (new StoreRentBusinessRequest())->rules();

        $this->assertSame(array_keys($personal), array_keys($business));

        $this->assertSame(['nullable', 'integer', 'between:1,127'], $personal['bedrooms']);
        $this->assertSame(['nullable', 'integer', 'min:0', 'max:9999'], $personal['roommates']);
        $this->assertSame(['nullable', 'numeric', 'between:1,127'], $business['bedrooms']);
        $this->assertSame(['nullable', 'numeric', 'min:0', 'max:9999'], $business['roommates']);

        unset($personal['bedrooms'], $personal['roommates'], $business['bedrooms'], $business['roommates']);
        $this->assertEquals($personal, $business);
    }

    public function test_business_store_drops_only_the_personal_coordinate_messages(): void
    {
        $personal = (new StoreRentPersonalRequest())->messages();
        $business = (new StoreRentBusinessRequest())->messages();

        unset($personal['latitude.between'], $personal['longitude.between']);

        $this->assertEquals($personal, $business);
    }
}
