import type { CoaAccountDto } from "@japra/api-contract";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface CoaAccountsTableProps {
  accounts: CoaAccountDto[];
}

export function CoaAccountsTable({ accounts }: CoaAccountsTableProps) {
  return (
    <ErpTableShell
      isEmpty={accounts.length === 0}
      emptyMessage="No Chart of Accounts entries found."
      head={
        <tr>
          <th className="px-4 py-3">Code</th>
          <th className="px-4 py-3">Account Name</th>
          <th className="px-4 py-3">Type</th>
          <th className="px-4 py-3">Flags</th>
        </tr>
      }
    >
      {accounts.map((a) => (
        <tr key={a.id} className="hover:bg-surface-2/40">
          <td className="px-4 py-2.5 font-mono font-semibold text-accent">{a.code}</td>
          <td className="px-4 py-2.5 text-ink">{a.name}</td>
          <td className="px-4 py-2.5 text-[11px] font-medium text-muted">
            {formatEnumLabel(a.account_type)}
          </td>
          <td className="px-4 py-2.5 font-mono text-[10.5px] text-muted">
            {a.is_system_account ? "System" : "Custom"}
            {a.branch_id ? " · Branch-Scoped" : ""}
            {a.is_interbranch_clearing ? " · Interbranch Eliminated" : ""}
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
