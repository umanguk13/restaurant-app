export type UUID = string;
export type ISODateString = string;
export type ISODateTimeString = string;
export type CurrencyCode = string;

export type ApiEnvironment = 'development' | 'test' | 'staging' | 'production';
export type SortOrder = 'asc' | 'desc';
export type PermissionAction = 'VIEW' | 'EDIT' | 'CREATE' | 'DELETE';
export type PermissionDomain =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'kitchen'
  | 'inventory'
  | 'procurement'
  | 'menu'
  | 'customers'
  | 'loyalty'
  | 'payments'
  | 'reports'
  | 'analytics'
  | 'organization'
  | 'workspace'
  | 'restaurant'
  | 'outlet'
  | 'users'
  | 'roles'
  | 'settings';

export type OwnershipScope = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
export type EntityStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'DRAFT';

export interface BaseEntity {
  id: UUID;
  createdAt: ISODateTimeString;
  updatedAt: ISODateTimeString;
  createdBy?: UUID;
  updatedBy?: UUID;
  deletedAt?: ISODateTimeString | null;
}

export interface OrganizationScoped {
  organizationId: UUID;
}

export interface WorkspaceScoped {
  workspaceId: UUID;
}

export interface RestaurantScoped {
  restaurantId: UUID;
}

export interface OutletScoped {
  outletId: UUID;
}

export interface ApiConfig {
  baseUrl: string;
  version: string;
  environment: ApiEnvironment;
  timeoutMs: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export type PageMeta = PaginationMeta;

export interface ApiListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: SortOrder;
  sortDirection?: SortOrder;
  status?: string;
  organizationId?: UUID;
  workspaceId?: UUID;
  restaurantId?: UUID;
  outletId?: UUID;
  categoryId?: UUID;
  supplierId?: UUID;
  customerId?: UUID;
  fromDate?: ISODateString;
  toDate?: ISODateString;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  meta?: Record<string, unknown>;
  success?: boolean;
}

export interface PagedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface ApiErrorDetails {
  [field: string]: string[] | string | number | boolean | null | undefined | Record<string, unknown>;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: ApiErrorDetails;
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
  requestId?: string;
}

export interface ApiError {
  code: string;
  message: string;
  status: number;
  requestId?: string;
  details?: unknown;
}

export type RequestState = 'idle' | 'loading' | 'success' | 'error';
export type ConnectionMode = 'online' | 'offline';

export interface ApiContextSelection {
  organizationId?: UUID;
  workspaceId?: UUID;
  restaurantId?: UUID;
  outletId?: UUID;
}

export interface ApiContextHeaders extends ApiContextSelection {
  requestId?: string;
}

export interface TaxConfiguration {
  taxCategoryId?: UUID;
  inclusive?: boolean;
  defaultRate?: number;
}

export interface Organization extends BaseEntity {
  name: string;
  code: string;
  legalName?: string;
  description?: string;
  status: EntityStatus;
}

export interface Workspace extends BaseEntity, OrganizationScoped {
  name: string;
  code: string;
  description?: string;
  status: EntityStatus;
}

export type RestaurantStatus = EntityStatus;

export interface Restaurant extends BaseEntity, WorkspaceScoped {
  name: string;
  code: string;
  legalName?: string;
  description?: string;
  status: RestaurantStatus;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  currency: CurrencyCode;
  timeZone: string;
  cuisineType?: string;
  taxConfiguration?: TaxConfiguration;
}

export type OutletStatus = EntityStatus | 'CLOSED';

export interface OperatingHoursWindow {
  dayOfWeek: string;
  openTime: string;
  closeTime: string;
  isClosed?: boolean;
}

export interface Outlet extends BaseEntity, RestaurantScoped {
  name: string;
  code: string;
  status: OutletStatus;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  managerUserId?: UUID;
  operatingHours?: OperatingHoursWindow[];
  timezone: string;
}

export type UserStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'INACTIVE';

export interface User extends BaseEntity {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  status: UserStatus;
}

export type RoleScope = OwnershipScope;
export type RoleStatus = EntityStatus;

export interface Role extends BaseEntity {
  name: string;
  description?: string;
  scope: RoleScope;
  status: RoleStatus;
}

export interface Permission extends BaseEntity {
  domain: PermissionDomain;
  resource: string;
  action: PermissionAction;
}

export interface UserRoleAssignment extends BaseEntity {
  userId: UUID;
  roleId: UUID;
  scopeType: OwnershipScope;
  scopeId: UUID;
}

export interface RolePermission extends BaseEntity {
  roleId: UUID;
  permissionId: UUID;
}

export type MenuStatus = EntityStatus;
export type MenuItemAvailability = 'AVAILABLE' | 'UNAVAILABLE' | 'OUT_OF_STOCK';

export interface Menu extends BaseEntity, RestaurantScoped {
  name: string;
  code?: string;
  description?: string;
  status: MenuStatus;
}

export interface MenuCategory extends BaseEntity, RestaurantScoped {
  menuId: UUID;
  name: string;
  description?: string;
  displayOrder?: number;
  status: MenuStatus;
}

export interface ModifierGroup extends BaseEntity, RestaurantScoped {
  name: string;
  selectionType: 'SINGLE' | 'MULTIPLE';
  required: boolean;
  status: MenuStatus;
}

export interface Modifier extends BaseEntity {
  modifierGroupId: UUID;
  name: string;
  priceAdjustment: number;
  status: MenuStatus;
}

export interface TaxCategory extends BaseEntity, RestaurantScoped {
  name: string;
  rate: number;
  inclusive: boolean;
  status: MenuStatus;
}

export interface MenuItem extends BaseEntity, RestaurantScoped {
  menuId: UUID;
  categoryId: UUID;
  name: string;
  description?: string;
  sku?: string;
  price: number;
  taxCategoryId?: UUID;
  status: MenuStatus;
  availability: MenuItemAvailability;
  imageUrl?: string;
  modifierGroupIds?: UUID[];
}

export type CustomerStatus = EntityStatus;
export type LoyaltyStatus = EntityStatus;

export interface Customer extends BaseEntity {
  workspaceId?: UUID;
  restaurantId?: UUID;
  name: string;
  phone?: string;
  email?: string;
  status: CustomerStatus;
}

export interface CustomerAddress extends BaseEntity {
  customerId: UUID;
  label?: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  country?: string;
  postalCode?: string;
  isDefault?: boolean;
}

export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface LoyaltyAccount extends BaseEntity {
  customerId: UUID;
  programId: UUID;
  pointsBalance: number;
  tier: LoyaltyTier;
  status: LoyaltyStatus;
}

export interface LoyaltyTransaction extends BaseEntity {
  loyaltyAccountId: UUID;
  type: 'EARN' | 'REDEEM' | 'ADJUST';
  points: number;
  reference?: string;
}

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'ONLINE' | 'PICKUP';
export type OrderStatus = 'DRAFT' | 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED';

export interface Order extends BaseEntity, RestaurantScoped, OutletScoped {
  orderNumber: string;
  orderType: OrderType;
  customerId?: UUID;
  status: OrderStatus;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  notes?: string;
}

export interface OrderItem extends BaseEntity {
  orderId: UUID;
  menuItemId: UUID;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  notes?: string;
  selectedModifierIds?: UUID[];
}

export interface OrderPayment extends BaseEntity {
  orderId: UUID;
  paymentId: UUID;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
}

export interface OrderDiscount extends BaseEntity {
  orderId: UUID;
  discountId?: UUID;
  type: 'PERCENTAGE' | 'FIXED';
  value: number;
  amount: number;
}

export interface OrderTax extends BaseEntity {
  orderId: UUID;
  taxCategoryId?: UUID;
  name: string;
  rate: number;
  amount: number;
}

export interface OrderStatusHistory extends BaseEntity {
  orderId: UUID;
  fromStatus?: OrderStatus;
  toStatus: OrderStatus;
  changedBy?: UUID;
}

export type KitchenOrderStatus = 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'SERVED' | 'CANCELLED';

export interface Kitchen extends BaseEntity, RestaurantScoped {
  name: string;
  status: EntityStatus;
}

export interface KitchenStation extends BaseEntity, RestaurantScoped {
  kitchenId: UUID;
  name: string;
  code?: string;
  status: EntityStatus;
}

export interface KOT extends BaseEntity, RestaurantScoped, OutletScoped {
  orderId: UUID;
  status: KitchenOrderStatus;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
}

export interface KOTItem extends BaseEntity {
  kotId: UUID;
  orderItemId: UUID;
  kitchenStationId: UUID;
  quantity: number;
  status: KitchenOrderStatus;
  notes?: string;
}

export interface InventoryCategory extends BaseEntity, RestaurantScoped {
  name: string;
  code?: string;
  status: EntityStatus;
}

export interface InventoryUnit extends BaseEntity, RestaurantScoped {
  name: string;
  symbol: string;
  decimalPrecision?: number;
  status: EntityStatus;
}

export interface InventoryItem extends BaseEntity, RestaurantScoped {
  name: string;
  sku: string;
  categoryId: UUID;
  unitId: UUID;
  reorderLevel: number;
  status: EntityStatus;
}

export interface StockBalance extends BaseEntity {
  inventoryItemId: UUID;
  outletId: UUID;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
}

export type StockMovementType = 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT' | 'WASTAGE' | 'TRANSFER';

export interface StockMovement extends BaseEntity {
  inventoryItemId: UUID;
  outletId: UUID;
  type: StockMovementType;
  quantity: number;
  referenceType?: string;
  referenceId?: UUID;
}

export interface Supplier extends BaseEntity, RestaurantScoped {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxInformation?: string;
  status: EntityStatus;
}

export type PurchaseOrderStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'SENT' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
export type GoodsReceiptStatus = 'PARTIAL' | 'FULL';

export interface PurchaseOrder extends BaseEntity, RestaurantScoped, OutletScoped {
  supplierId: UUID;
  purchaseOrderNumber: string;
  orderDate: ISODateString;
  expectedDeliveryDate?: ISODateString;
  status: PurchaseOrderStatus;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
}

export interface PurchaseOrderItem extends BaseEntity {
  purchaseOrderId: UUID;
  inventoryItemId: UUID;
  quantity: number;
  unitPrice: number;
  tax: number;
  total: number;
}

export interface GoodsReceipt extends BaseEntity, OutletScoped {
  purchaseOrderId: UUID;
  receiptNumber: string;
  receivedAt: ISODateTimeString;
  status: GoodsReceiptStatus;
}

export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'WALLET' | 'ONLINE' | 'OTHER';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'PARTIAL' | 'REFUNDED';

export interface Payment extends BaseEntity, RestaurantScoped, OutletScoped {
  orderId?: UUID;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionReference?: string;
  processedAt?: ISODateTimeString;
}

export interface TaxRecord extends BaseEntity, RestaurantScoped {
  outletId?: UUID;
  orderId?: UUID;
  paymentId?: UUID;
  taxCategoryId?: UUID;
  taxRate: number;
  amount: number;
  referenceType?: string;
  referenceId?: UUID;
}

export type DiscountType = 'PERCENTAGE' | 'FIXED';

export interface Discount extends BaseEntity, RestaurantScoped {
  outletId?: UUID;
  orderId?: UUID;
  code?: string;
  name: string;
  type: DiscountType;
  value: number;
  amount: number;
  status: EntityStatus;
}

export interface ReportDefinition extends BaseEntity, RestaurantScoped {
  code: string;
  name: string;
  description?: string;
  category: string;
  status: EntityStatus;
}

export interface ReportExecution extends BaseEntity, RestaurantScoped {
  reportDefinitionId: UUID;
  outletId?: UUID;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  requestedAt: ISODateTimeString;
  completedAt?: ISODateTimeString;
  resultUrl?: string;
}

export interface AnalyticsMetric extends BaseEntity, RestaurantScoped {
  outletId?: UUID;
  metricKey: string;
  label: string;
  value: number;
  unit?: string;
  capturedAt: ISODateTimeString;
}

export type OnlineOrderChannel = 'WEBSITE' | 'QR' | 'AGGREGATOR' | 'MOBILE_APP';

export interface OnlineOrderSettings extends BaseEntity, RestaurantScoped {
  outletId?: UUID;
  enabledChannels: OnlineOrderChannel[];
  acceptOrders: boolean;
  orderingLeadTimeMinutes?: number;
}

export interface QRTable extends BaseEntity, RestaurantScoped, OutletScoped {
  tableNumber: string;
  qrToken: string;
  status: EntityStatus;
}

export interface OrderingSession extends BaseEntity {
  qrTableId: UUID;
  customerReference?: string;
  startedAt: ISODateTimeString;
  expiresAt?: ISODateTimeString;
  status: 'ACTIVE' | 'EXPIRED' | 'COMPLETED' | 'CANCELLED';
}

export interface RestaurantSettings extends BaseEntity, RestaurantScoped {
  language?: string;
  currency: CurrencyCode;
  timezone: string;
  taxConfiguration?: TaxConfiguration;
}

export interface OutletSettings extends BaseEntity, OutletScoped {
  serviceModes?: OrderType[];
  timezone?: string;
}

export interface NotificationSettings extends BaseEntity, RestaurantScoped {
  outletId?: UUID;
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  pushEnabled?: boolean;
}

export interface AuditLog extends BaseEntity, RestaurantScoped {
  outletId?: UUID;
  actorUserId?: UUID;
  action: string;
  resourceType: string;
  resourceId: UUID;
  metadata?: Record<string, unknown>;
}

export type EntityCreatePayload<T> = Omit<T, keyof BaseEntity>;
export type EntityUpdatePayload<T> = Partial<EntityCreatePayload<T>>;

export interface CrudApiService<T extends BaseEntity, CreateDto = EntityCreatePayload<T>, UpdateDto = EntityUpdatePayload<T>, Query extends ApiListQuery = ApiListQuery> {
  list(query?: Query): Promise<PagedResponse<T>> | import('rxjs').Observable<PagedResponse<T>>;
  getById(id: UUID): Promise<ApiResponse<T>> | import('rxjs').Observable<ApiResponse<T>>;
  create(payload: CreateDto): Promise<ApiResponse<T>> | import('rxjs').Observable<ApiResponse<T>>;
  update(id: UUID, payload: UpdateDto): Promise<ApiResponse<T>> | import('rxjs').Observable<ApiResponse<T>>;
  delete(id: UUID): Promise<void> | import('rxjs').Observable<void>;
}

export interface RestaurantApiService extends CrudApiService<Restaurant> {}
export interface OutletApiService extends CrudApiService<Outlet> {}
export interface UserApiService extends CrudApiService<User> {}
export interface RoleApiService extends CrudApiService<Role> {}
export interface MenuApiService extends CrudApiService<Menu> {}
export interface CustomerApiService extends CrudApiService<Customer> {}
export interface InventoryApiService extends CrudApiService<InventoryItem> {}
export interface SupplierApiService extends CrudApiService<Supplier> {}
export interface ProcurementApiService extends CrudApiService<PurchaseOrder> {}
export interface OrderApiService extends CrudApiService<Order> {}
export interface KitchenApiService extends CrudApiService<KOT> {}
export interface PaymentApiService extends CrudApiService<Payment> {}
export interface ReportApiService extends CrudApiService<ReportDefinition> {}
export interface AnalyticsApiService extends CrudApiService<AnalyticsMetric> {}

export interface AuthorizationContract {
  can(domain: PermissionDomain | string, action: PermissionAction, scope?: { scopeType: OwnershipScope; scopeId: UUID }): boolean;
}

export interface CollectionResponse<T> {
  data: T[];
  pagination: PaginationMeta;
  meta?: PaginationMeta;
}

export interface PageRequest {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortDirection?: SortOrder;
}

export type ListQuery = ApiListQuery;