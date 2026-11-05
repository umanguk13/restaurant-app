export type NavigationContext = 'overview' | 'sales' | 'operations' | 'catalog' | 'customers' | 'finance' | 'analytics' | 'administration';
export type RequiredContextLevel = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';

export interface NavigationCapability {
  domain: string;
  action: string;
  scope: RequiredContextLevel;
}

export interface NavigationItem {
  id: string;
  label: string;
  icon: string;
  route?: string;
  children?: NavigationItem[];
  section?: NavigationContext;
  feature?: string;
  permission?: string;
  requiredCapability?: NavigationCapability;
  additionalRequiredCapabilities?: NavigationCapability[];
  requiredContextLevel?: RequiredContextLevel;
  disabled?: boolean;
}
