<?php

namespace Tests\Feature;

use App\Http\Requests\StoreSaleRequest;
use App\Http\Requests\UpdateSaleRequest;
use App\Services\ImageProcessingService;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Validator as ValidatorContract;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_application_returns_a_successful_response(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200);
    }

    public function test_image_extensions_are_derived_from_supported_mime_types(): void
    {
        $service = new ImageProcessingService;

        $this->assertSame('jpg', $service->extensionForMimeType('image/jpeg'));
        $this->assertSame('png', $service->extensionForMimeType('image/png'));
        $this->assertSame('webp', $service->extensionForMimeType('image/webp'));
        $this->assertSame('heic', $service->extensionForMimeType('image/heic'));
        $this->assertSame('heif', $service->extensionForMimeType('image/heif'));

        $this->expectException(\InvalidArgumentException::class);
        $service->extensionForMimeType('text/html');
    }

    public function test_sale_creation_requires_bounded_location_data(): void
    {
        $valid = [
            'type' => 'apartment',
            'name' => 'Test property',
            'location' => 'Test area',
            'price' => 100,
            'area' => 100,
        ];

        $validRequest = $this->validateSaleRequest(new StoreSaleRequest, [
            ...$valid,
            'address' => 'Test address',
            'latitude' => 33.5,
            'longitude' => 35.5,
        ]);

        $this->assertTrue($validRequest->passes(), json_encode($validRequest->errors()->toArray()));

        $partialCoordinates = $this->validateSaleRequest(new StoreSaleRequest, [
            ...$valid,
            'address' => 'Test address',
            'latitude' => 33.5,
        ]);

        $this->assertTrue($partialCoordinates->fails());
        $this->assertArrayHasKey('latitude', $partialCoordinates->errors()->toArray());

        $outOfRange = $this->validateSaleRequest(new StoreSaleRequest, [
            ...$valid,
            'address' => 'Test address',
            'latitude' => 91,
            'longitude' => 181,
        ]);

        $this->assertTrue($outOfRange->fails());
        $this->assertArrayHasKey('latitude', $outOfRange->errors()->toArray());
        $this->assertArrayHasKey('longitude', $outOfRange->errors()->toArray());

        $overlongAddress = $this->validateSaleRequest(new StoreSaleRequest, [
            ...$valid,
            'address' => str_repeat('a', 501),
        ]);

        $this->assertTrue($overlongAddress->fails());
        $this->assertArrayHasKey('address', $overlongAddress->errors()->toArray());
    }

    public function test_sale_updates_reject_partial_or_out_of_range_coordinates(): void
    {
        $partialCoordinates = $this->validateSaleRequest(new UpdateSaleRequest, [
            'longitude' => 35.5,
        ]);

        $this->assertTrue($partialCoordinates->fails());
        $this->assertArrayHasKey('latitude', $partialCoordinates->errors()->toArray());

        $outOfRange = $this->validateSaleRequest(new UpdateSaleRequest, [
            'latitude' => -91,
            'longitude' => 181,
        ]);

        $this->assertTrue($outOfRange->fails());
        $this->assertArrayHasKey('latitude', $outOfRange->errors()->toArray());
        $this->assertArrayHasKey('longitude', $outOfRange->errors()->toArray());

        $this->assertTrue($this->validateSaleRequest(new UpdateSaleRequest, [
            'name' => 'Updated name',
        ])->passes());
    }

    private function validateSaleRequest(
        StoreSaleRequest|UpdateSaleRequest $request,
        array $data
    ): ValidatorContract {
        $request = $request::create('/', 'POST', $data);
        $validator = Validator::make($data, $request->rules());

        foreach ($request->after() as $callback) {
            $validator->after($callback);
        }

        return $validator;
    }
}
