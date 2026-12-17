<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'turnstile' => [
        'secret' => env('TURNSTILE_SECRET_KEY'),
    ],

    'xendit' => [
        'secret_key' => env('XENDIT_SECRET_KEY'),
        'callback_token' => env('XENDIT_CALLBACK_TOKEN'),
        'base_url' => env('XENDIT_BASE_URL', 'https://api.xendit.co'),
    ],

    'channels' => [
        'shopee' => [
            'webhook_secret' => env('SHOPEE_WEBHOOK_SECRET'),
        ],
        'tokopedia' => [
            'webhook_secret' => env('TOKOPEDIA_WEBHOOK_SECRET'),
        ],
        'tiktok_shop' => [
            'webhook_secret' => env('TIKTOK_SHOP_WEBHOOK_SECRET'),
        ],
    ],

    'bi_jisdor' => [
        'endpoint' => env('BI_JISDOR_ENDPOINT', 'https://www.bi.go.id/biwebservice/wskursbi.asmx/getSubKursJisdor1'),
        'timeout_seconds' => (int) env('BI_JISDOR_TIMEOUT_SECONDS', 10),
    ],

    'whatsapp' => [
        'endpoint' => env('WHATSAPP_GATEWAY_URL'),
        'token' => env('WHATSAPP_GATEWAY_TOKEN'),
        'sender' => env('WHATSAPP_SENDER_NUMBER'),
    ],

];
