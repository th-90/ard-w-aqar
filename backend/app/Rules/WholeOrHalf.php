<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class WholeOrHalf implements ValidationRule
{
    /**
     * Run the validation rule.
     *
     * Accepts whole numbers (1, 2, 3) and halves (0.5, 1.5, 2.5).
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $number = (float) $value;
        $doubled = $number * 2;

        if ($doubled !== (float) (int) $doubled) {
            $fail('The :attribute must be a whole number or a half (e.g. 1, 2, or 1.5).');
        }
    }
}