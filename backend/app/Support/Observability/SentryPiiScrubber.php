<?php

declare(strict_types=1);

namespace App\Support\Observability;

use App\Services\TenantContext;
use Illuminate\Support\Facades\Context;
use Sentry\Breadcrumb;
use Sentry\Event;
use Sentry\EventHint;
use Sentry\UserDataBag;

/**
 * Sentry `before_send` and `before_send_transaction` scrubber enforcing UU PDP compliance
 * and propagating `request_id` + `tenant_id` correlation tags.
 */
final class SentryPiiScrubber
{
    public static function beforeSend(Event $event, ?EventHint $hint = null): ?Event
    {
        return self::scrubEvent($event);
    }

    public static function beforeSendTransaction(Event $transaction, ?EventHint $hint = null): ?Event
    {
        return self::scrubEvent($transaction);
    }

    public static function scrubEvent(Event $event): Event
    {
        self::attachCorrelationTags($event);

        // 1. Strip direct user PII (keep opaque user UUID id only)
        $user = $event->getUser();
        if ($user instanceof UserDataBag) {
            $user->setEmail(null);
            $user->setUsername(null);
            $user->setIpAddress(null);
            foreach (array_keys($user->getMetadata()) as $metaKey) {
                if (PiiScrubber::isSensitiveKey((string) $metaKey)) {
                    $user->setMetadata((string) $metaKey, PiiScrubber::REDACTED);
                }
            }
        }

        // 2. Scrub HTTP request headers, cookies, query string, and body
        $request = $event->getRequest();
        if ($request !== []) {
            $event->setRequest(self::scrubRequestPayload($request));
        }

        // 3. Scrub extra & custom contexts
        $extra = $event->getExtra();
        if ($extra !== []) {
            $event->setExtra(PiiScrubber::scrubArray($extra));
        }

        foreach ($event->getContexts() as $contextName => $contextData) {
            if (is_array($contextData)) {
                $event->setContext((string) $contextName, PiiScrubber::scrubArray($contextData));
            }
        }

        // 4. Scrub tags (preserve request_id & tenant_id)
        $tags = $event->getTags();
        if ($tags !== []) {
            $scrubbedTags = [];
            foreach ($tags as $tagKey => $tagValue) {
                $scrubbedTags[$tagKey] = PiiScrubber::isSensitiveKey((string) $tagKey)
                    ? PiiScrubber::REDACTED
                    : PiiScrubber::scrubString((string) $tagValue);
            }
            $event->setTags($scrubbedTags);
        }

        // 5. Scrub event message & exception messages
        $message = $event->getMessage();
        if (is_string($message) && $message !== '') {
            $params = $event->getMessageParams();
            $event->setMessage(
                PiiScrubber::scrubString($message),
                is_array($params) ? PiiScrubber::scrubArray($params) : [],
                $event->getMessageFormatted() !== null
                    ? PiiScrubber::scrubString($event->getMessageFormatted())
                    : null,
            );
        }

        foreach ($event->getExceptions() as $exceptionBag) {
            $value = $exceptionBag->getValue();
            if ($value !== null && $value !== '') {
                $exceptionBag->setValue(PiiScrubber::scrubString($value));
            }
        }

        // 6. Scrub breadcrumbs
        $breadcrumbs = $event->getBreadcrumbs();
        if ($breadcrumbs !== []) {
            $scrubbedBreadcrumbs = [];
            foreach ($breadcrumbs as $breadcrumb) {
                $cleanMessage = $breadcrumb->getMessage() !== null
                    ? PiiScrubber::scrubString($breadcrumb->getMessage())
                    : null;

                $cleanMeta = PiiScrubber::scrubArray($breadcrumb->getMetadata());

                $scrubbedBreadcrumbs[] = new Breadcrumb(
                    $breadcrumb->getLevel(),
                    $breadcrumb->getType(),
                    $breadcrumb->getCategory(),
                    $cleanMessage,
                    $cleanMeta,
                    $breadcrumb->getTimestamp(),
                );
            }
            $event->setBreadcrumb($scrubbedBreadcrumbs);
        }

        return $event;
    }

    /**
     * @param  array<string, mixed>  $request
     * @return array<string, mixed>
     */
    private static function scrubRequestPayload(array $request): array
    {
        if (isset($request['headers']) && is_array($request['headers'])) {
            $request['headers'] = PiiScrubber::scrubArray($request['headers']);
        }

        if (isset($request['cookies'])) {
            $request['cookies'] = is_array($request['cookies'])
                ? array_fill_keys(array_keys($request['cookies']), PiiScrubber::REDACTED)
                : PiiScrubber::REDACTED;
        }

        if (isset($request['query_string']) && is_string($request['query_string'])) {
            $request['query_string'] = PiiScrubber::scrubString($request['query_string']);
        }

        if (isset($request['data'])) {
            $request['data'] = PiiScrubber::scrubValue($request['data']);
        }

        if (isset($request['env']) && is_array($request['env'])) {
            $request['env'] = PiiScrubber::scrubArray($request['env']);
        }

        return $request;
    }

    private static function attachCorrelationTags(Event $event): void
    {
        $existingTags = $event->getTags();

        if (! isset($existingTags['request_id'])) {
            $requestId = Context::get('request_id');
            if (is_string($requestId) && $requestId !== '') {
                $event->setTag('request_id', $requestId);
            }
        }

        if (! isset($existingTags['tenant_id'])) {
            $tenantId = Context::get('tenant_id');
            if ((! is_string($tenantId) || $tenantId === '') && app()->bound(TenantContext::class)) {
                $tenantId = app(TenantContext::class)->tenantId();
            }
            if (is_string($tenantId) && $tenantId !== '') {
                $event->setTag('tenant_id', $tenantId);
            }
        }
    }
}
