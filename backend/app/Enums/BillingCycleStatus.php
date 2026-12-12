<?php

namespace App\Enums;

enum BillingCycleStatus: string
{
    case Open = 'open';
    case Closed = 'closed';
    case Paid = 'paid';
}
