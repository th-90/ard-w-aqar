<?php

namespace Tests\Feature;

use Tests\TestCase;

class ForceHttpsTest extends TestCase
{
    public function test_http_is_rejected_outside_local_and_testing(): void
    {
        $this->app->detectEnvironment(fn (): string => 'production');

        $this->postJson('/api/auth/login', [])
            ->assertStatus(426)
            ->assertJson(['message' => 'HTTPS is required.']);
    }

    public function test_https_is_allowed_outside_local_and_testing(): void
    {
        $this->app->detectEnvironment(fn (): string => 'production');

        $this->postJson('https://localhost/api/auth/login', [])
            ->assertStatus(422);
    }

    public function test_http_is_allowed_in_local(): void
    {
        $this->app->detectEnvironment(fn (): string => 'local');

        $this->postJson('/api/auth/login', [])
            ->assertStatus(422);
    }

    public function test_http_is_allowed_in_local_private_network(): void
    {
        $this->app->detectEnvironment(fn (): string => 'local');

        $this->postJson('http://192.168.1.122:8000/api/auth/login', [])
            ->assertStatus(422);
    }

    public function test_http_is_rejected_in_local_on_public_host(): void
    {
        $this->app->detectEnvironment(fn (): string => 'local');

        $this->postJson('http://api.example.test/api/auth/login', [])
            ->assertStatus(426);
    }

    public function test_http_is_allowed_in_testing(): void
    {
        $this->postJson('/api/auth/login', [])
            ->assertStatus(422);
    }
}
