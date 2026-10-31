export interface TopbarSearchProps {
  placeholder?: string;
  value?: string;
  onChange?: (val: string) => void;
  onSubmit?: () => void;
  onOpenCommand?: () => void;
  className?: string;
}

