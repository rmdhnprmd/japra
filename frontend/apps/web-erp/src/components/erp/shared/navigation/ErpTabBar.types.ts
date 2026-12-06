export interface ErpButtonTabItem<T extends string = string> {
  key: T;
  label: string;
  count?: number;
  visible?: boolean;
}

export interface ErpLinkTabItem {
  href: string;
  label: string;
  active: boolean;
  count?: number;
}
