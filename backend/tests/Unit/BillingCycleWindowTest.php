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
            'wednesday starts cycle' => ['2026-12-09', '2026-12-09', '2026-12-15', '2026-12-20'],
            'thursday mid cycle'     => ['2026-12-10', '2026-12-09', '2026-12-15', '2026-12-20'],
            'friday mid cycle'       => ['2026-12-11', '2026-12-09', '2026-12-15', '2026-12-20'],
            'saturday mid cycle'     => ['2026-12-12', '2026-12-09', '2026-12-15', '2026-12-20'],
            'sunday mid cycle'       => ['2026-12-13', '2026-12-09', '2026-12-15', '2026-12-20'],
            'monday before cutoff'   => ['2026-12-14', '2026-12-09', '2026-12-15', '2026-12-20'],
            'tuesday cutoff day'     => ['2026-12-15', '2026-12-09', '2026-12-15', '2026-12-20'],
            'next wednesday new'     => ['2026-12-16', '2026-12-16', '2026-12-22', '2026-12-27'],
            'cross year boundary'    => ['2026-12-31', '2026-12-30', '2027-01-05', '2027-01-10'],
        ];
    }

    #[DataProvider('weekDatesProvider')]
    public function test_resolves_wednesday_to_tuesday_window_and_sunday_payment(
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
        $this->assertSame(3, $window['starts_on']->dayOfWeekIso); // Miércoles
        $this->assertSame(2, $window['ends_on']->dayOfWeekIso);   // Martes
        $this->assertSame(7, $window['payment_due_on']->dayOfWeekIso); // Domingo
    }

    public function test_multiplies_decimal_quantity_and_cop_price_without_float_drift(): void
    {
        $service = new BillingCycleService;

        $this->assertSame('29250.00', $service->multiplyMoney('6.500', '4500.00'));
        $this->assertSame('10075.00', $service->multiplyMoney('3.250', '3100.00'));
        $this->assertSame('36250.00', $service->multiplyMoney('0.250', '145000.00'));
    }
}
