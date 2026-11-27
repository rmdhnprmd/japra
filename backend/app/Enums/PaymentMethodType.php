<?php

declare(strict_types=1);

namespace App\Enums;

enum PaymentMethodType: string
{
    case CASH = 'CASH';
    case QRIS = 'QRIS';
    case CARD = 'CARD';
    case DEBIT_CARD = 'DEBIT_CARD';
    case TRANSFER = 'TRANSFER';
    case EWALLET = 'EWALLET';
    case SPLIT = 'SPLIT';
}
