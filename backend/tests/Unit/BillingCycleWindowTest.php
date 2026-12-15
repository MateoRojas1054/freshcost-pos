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
            'monday closes cycle 1'        => ['2026-11-30', '2026-11-24', '2026-11-30', '2026-12-06'],
            'tuesday starts cycle 2'       => ['2026-12-01', '2026-12-01', '2026-12-07', '2026-12-13'],
            'thursday mid cycle 2'         => ['2026-12-03', '2026-12-01', '2026-12-07', '2026-12-13'],
            'sunday mid cycle 2'           => ['2026-12-06', '2026-12-01', '2026-12-07', '2026-12-13'],
            'monday closes cycle 2'        => ['2026-12-07', '2026-12-01', '2026-12-07', '2026-12-13'],
            'wednesday mid cycle 3'        => ['2026-12-09', '2026-12-08', '2026-12-14', '2026-12-20'],
            'monday closes cycle 3'        => ['2026-12-14', '2026-12-08', '2026-12-14', '2026-12-20'],
            'next tuesday opens new cycle' => ['2026-12-15', '2026-12-15', '2026-12-21', '2026-12-27'],
            'cross year boundary'          => ['2026-12-31', '2026-12-29', '2027-01-04', '2027-01-10'],
        ];
    }

    #[DataProvider('weekDatesProvider')]
    public function test_resolves_tuesday_to_monday_window_and_following_sunday_payment(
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
        $this->assertSame(2, $window['starts_on']->dayOfWeekIso);      // Martes
        $this->assertSame(1, $window['ends_on']->dayOfWeekIso);        // Lunes
        $this->assertSame(7, $window['payment_due_on']->dayOfWeekIso); // Domingo siguiente
        $this->assertEquals(6, $window['starts_on']->diffInDays($window['ends_on']));
        $this->assertEquals(6, $window['ends_on']->diffInDays($window['payment_due_on']));
    }

    public function test_multiplies_decimal_quantity_and_cop_price_without_float_drift(): void
    {
        $service = new BillingCycleService;

        $this->assertSame('29250.00', $service->multiplyMoney('6.500', '4500.00'));
        $this->assertSame('10075.00', $service->multiplyMoney('3.250', '3100.00'));
        $this->assertSame('36250.00', $service->multiplyMoney('0.250', '145000.00'));
    }
}
