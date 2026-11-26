<?php

declare(strict_types=1);

namespace App\Enums;

enum PaymentMethodType: string
{
    case CASH = 'CASH';
    case QRIS = 'QRIS';
    case CARD = 'CARD';
    case EWALLET = 'EWALLET';
}
