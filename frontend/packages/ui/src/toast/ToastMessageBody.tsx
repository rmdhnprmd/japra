"use client";

interface ToastMessageBodyProps {
  title: string;
  description?: string;
}

export function ToastMessageBody({ title, description }: ToastMessageBodyProps) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[13px] font-medium leading-[1.4] tracking-[-0.01em] text-ink tabular-nums break-words">
        {title}
      </span>
      {description ? (
        <span className="text-[12px] font-normal leading-[1.45] text-muted break-words">
          {description}
        </span>
      ) : null}
    </div>
  );
}
