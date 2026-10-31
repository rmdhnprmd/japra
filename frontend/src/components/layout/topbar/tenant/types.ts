export interface TopbarTenant {
  name: string;
  branch?: string;
  onClick?: () => void;
}

export interface TopbarTenantProps {
  tenant?: TopbarTenant;
  name?: string;
  branch?: string;
  onClick?: () => void;
  className?: string;
}

