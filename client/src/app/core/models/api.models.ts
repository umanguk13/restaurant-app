export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  token?: string;
  user?: AppUser;
  errors?: Array<{ field: string; message: string }>;
}

export interface AppUser {
  user_id: number;
  company_id: number;
  role_id: number;
  role_name: string;
  username: string;
  full_name: string;
}

export interface DashboardStats {
  sales_count: number;
  total_sales_revenue: number;
  payments_count: number;
  total_payments: number;
  inquiries_count: number;
  customers_count: number;
  projects_count: number;
  units_count: number;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface ProfileUpdatePayload {
  username: string;
  full_name: string;
  email?: string;
}

export interface CustomerPayload {
  company_id?: number;
  full_name: string;
  email: string;
  phone: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  aadhar_number?: string;
  pan_number?: string;
}

export interface ProjectPayload {
  company_id?: number | null;
  project_name: string;
  project_type: 'FLAT' | 'PLOT';
  location: string;
  description?: string | null;
  total_units: number;
  start_date?: string | null;
  expected_completion?: string | null;
  status?: string | null;
}

export interface InquiryPayload {
  customer_id: number;
  unit_id: number;
  agent_id: number;
  project_id: number;
  unit_type: 'PLOT' | 'FLAT' | 'BUNGALOW';
  discussion_notes?: string;
  next_followup_date?: string;
  inquiry_date?: string;
  inquiry_status?: string;
  notes?: string;
}

export interface SalePayload {
  customer_id: number;
  unit_id: number;
  sale_price: number;
  sale_date: string;
  agent_id?: number;
  inquiry_id?: number;
  booking_date?: string;
  booking_valid_till?: string;
  sale_status?: string;
  remarks?: string;
}

export interface PaymentPayload {
  sale_id: number;
  amount: number;
  payment_date: string;
  payment_method: 'CASH' | 'CHEQUE' | 'WIRE_TRANSFER' | 'UPI' | 'CREDIT_CARD';
  transaction_ref?: string;
}

export interface CompanyPayload {
  company_name: string;
  email: string;
  phone: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface PortalPayload {
  company_id?: number;
  portal_name: string;
  portal_slug: string;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface RolePayload {
  role_name: string;
  description?: string;
  permission_ids?: number[];
}

export interface CompanyAdminPayload {
  company_name: string;
  username: string;
  password: string;
  full_name: string;
  email: string;
}

export interface UserPayload {
  company_id?: number;
  username: string;
  password: string;
  full_name: string;
  email: string;
  role_name?: 'SUPER_ADMIN' | 'ADMIN' | 'ACCOUNTS' | 'MANAGER' | 'AGENT';
  role_id?: number;
}

export interface AgentPayload {
  agent_name: string;
  email: string;
  phone: string;
  address?: string;
  commission_rate?: number;
  status?: string;
}

export interface UnitPayload {
  unit_number: string;
  unit_type: 'FLAT' | 'PLOT';
  project_id: number;
  size_sqft: number;
  base_price: number;
  status?: string;
}

export interface UnitDetailsPayload {
  bhk?: number;
  bathrooms?: number;
  parking_spaces?: number;
  floor_number?: number;
  amenities?: string;
}

export interface FollowupPayload {
  followup_date: string;
  followup_type: 'CALL' | 'VISIT' | 'EMAIL' | 'SMS';
  notes?: string;
  next_followup_date?: string;
}

export interface ConvertInquiryPayload {
  sale_price: number;
  sale_date: string;
  notes?: string;
}

export interface SaleFromInquiryPayload {
  inquiry_id: number;
  sale_price: number;
  sale_date: string;
}

export interface SaleStatusPayload {
  status: 'BOOKED' | 'REGISTERED' | 'POSSESSION' | 'CANCELLED';
}

export interface MilestonePayload {
  milestone_type: 'BOOKING' | 'REGISTRATION' | 'POSSESSION';
  scheduled_date: string;
  notes?: string;
}

export interface VerifyPaymentPayload {
  verified_amount: number;
  verified_date: string;
  notes?: string;
}

export interface DocumentPayload {
  document_name: string;
  document_type: 'AGREEMENT' | 'INVOICE' | 'RECEIPT' | 'REGISTRATION' | 'OTHER';
  sale_id?: number;
  notes?: string;
  file_url: string;
}

export interface CommissionPayPayload {
  paid_date: string;
  payment_method?: string;
  transaction_ref?: string;
  notes?: string;
}
