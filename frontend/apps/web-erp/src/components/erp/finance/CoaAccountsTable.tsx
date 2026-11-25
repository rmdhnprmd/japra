import type { CoaAccountDto } from "@japra/api-contract";

interface CoaAccountsTableProps {
  accounts: CoaAccountDto[];
}

export function CoaAccountsTable({ accounts }: CoaAccountsTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="px-4 py-3">Code</th>
            <th className="px-4 py-3">Account Name</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Flags</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {accounts.map((a) => (
            <tr key={a.id} className="hover:bg-surface-2/40">
              <td className="px-4 py-2.5 font-mono font-semibold text-accent">{a.code}</td>
              <td className="px-4 py-2.5 text-ink">{a.name}</td>
              <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{a.account_type}</td>
              <td className="px-4 py-2.5 font-mono text-[10.5px] text-muted">
                {a.is_system_account ? "System" : "Custom"}
                {a.branch_id ? " · Branch-Scoped" : ""}
                {a.is_interbranch_clearing ? " · Interbranch Eliminated" : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
