<?php

declare(strict_types=1);

use App\Models\Role;
use App\Models\User;
use App\Services\Sales\SalesDocumentSupportService;
use Illuminate\Support\Collection;
use Symfony\Component\Uid\Uuid;

it('serializes creator id, name, avatar data url, and optional role label consistently', function (): void {
    $user = new User;
    $user->id = Uuid::v7()->toRfc4122();
    $user->full_name = 'Siti Sales';
    $user->avatar_data_url = 'data:image/png;base64,iVBORw0KGgo=';

    $role = new Role;
    $role->id = Uuid::v7()->toRfc4122();
    $role->code = 'SALES_STAFF';
    $role->base_built_in_code = 'SALES_STAFF';
    $user->setRelation('roles', new Collection([$role]));

    expect(SalesDocumentSupportService::serializeCreatorParty($user->id, $user))->toBe([
        'created_by' => $user->id,
        'created_by_name' => 'Siti Sales',
        'created_by_avatar_data_url' => 'data:image/png;base64,iVBORw0KGgo=',
    ]);

    expect(SalesDocumentSupportService::serializeCreatorParty($user->id, $user, includeRoleLabel: true))->toBe([
        'created_by' => $user->id,
        'created_by_name' => 'Siti Sales',
        'created_by_avatar_data_url' => 'data:image/png;base64,iVBORw0KGgo=',
        'created_by_role_label' => 'Sales',
    ]);

    expect(SalesDocumentSupportService::serializeCreatorParty(null, null, includeRoleLabel: true))->toBe([
        'created_by' => null,
        'created_by_name' => null,
        'created_by_avatar_data_url' => null,
        'created_by_role_label' => null,
    ]);
});
