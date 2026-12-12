<?php

namespace Tests\Unit;

use App\Services\BillingCycleService;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class BillingCycleWindowTest extends TestCase
{
    /**
     * @return array<string, array{string, string, string, string}>
     */
    public static function weekDatesProvider(): array
    {
        return [
            'monday exception maps to upcoming sunday'  => ['2026-11-09', '2026-11-11', '2026-11-15', '2026-11-15'],
            'tuesday exception maps to upcoming sunday' => ['2026-11-10', '2026-11-11', '2026-11-15', '2026-11-15'],
            'wednesday starts cycle'                    => ['2026-12-09', '2026-12-09', '2026-12-13', '2026-12-13'],
            'thursday mid cycle'                        => ['2026-12-10', '2026-12-09', '2026-12-13', '2026-12-13'],
            'friday mid cycle'                          => ['2026-12-11', '2026-12-09', '2026-12-13', '2026-12-13'],
            'saturday mid cycle'                        => ['2026-12-12', '2026-12-09', '2026-12-13', '2026-12-13'],
            'sunday closing and payment day'            => ['2026-12-13', '2026-12-09', '2026-12-13', '2026-12-13'],
            'next monday exception maps to next sunday' => ['2026-12-14', '2026-12-16', '2026-12-20', '2026-12-20'],
            'cross year boundary'                       => ['2026-12-31', '2026-12-30', '2027-01-03', '2027-01-03'],
        ];
    }

    #[DataProvider('weekDatesProvider')]
    public function test_resolves_wednesday_to_sunday_window_and_same_sunday_payment(
        string $inputDate,
        string $expectedStart,
        string $expectedEnd,
        string $expectedPayment
    ): void {
        $service = new BillingCycleService;
        $window = $service->resolveWindowForDate(CarbonImmutable::parse($inputDate, 'America/Bogota'));

        $this->assertSame($expectedStart, $window['starts_on']->toDateString());
        $this->assertSame($expectedEnd, $window['ends_on']->toDateString());
        $this->assertSame($expectedPayment, $window['payment_due_on']->toDateString());
        $this->assertSame(3, $window['starts_on']->dayOfWeekIso);      // Miércoles
        $this->assertSame(7, $window['ends_on']->dayOfWeekIso);        // Domingo
        $this->assertSame(7, $window['payment_due_on']->dayOfWeekIso); // Domingo
        $this->assertSame($window['ends_on']->toDateString(), $window['payment_due_on']->toDateString());
    }

    public function test_multiplies_decimal_quantity_and_cop_price_without_float_drift(): void
    {
        $service = new BillingCycleService;

        $this->assertSame('29250.00', $service->multiplyMoney('6.500', '4500.00'));
        $this->assertSame('10075.00', $service->multiplyMoney('3.250', '3100.00'));
        $this->assertSame('36250.00', $service->multiplyMoney('0.250', '145000.00'));
    }
}
