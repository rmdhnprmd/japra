interface ErpStatusBoxProps {
  message: string;
}

export function ErpStatusBox({ message }: ErpStatusBoxProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
      {message}
    </div>
  );
}
