import { Transaction } from 'sequelize';
import { CatalogPricingMode, MenuItem, MenuItemAvailability, MenuItemModifierGroup, MenuItemPrice, MenuItemVariant, Modifier, ModifierGroup, TaxCategory } from '../../catalog/domain/entities';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { OutletSettings, RestaurantSettings } from '../../restaurant-admin/domain/entities';
import { Order, OrderDiscount, OrderDiscountInput, OrderItem, OrderItemInput, OrderItemModifier, OrderPayment, OrderPaymentInput, OrderStatusHistory, ListOrdersQuery, OrderStatus, TransitionOrderStatusInput, OrderTax, CreateOrderInput, UpdateOrderInput, UUID } from './entities';

export interface OrderRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Order | null>;
  findByOrderNumber(restaurantId: UUID, orderNumber: string, transaction?: Transaction | null): Promise<Order | null>;
  list(query: ListOrdersQuery): Promise<{ data: Order[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  create(input: CreateOrderInput & {
    orderNumber: string;
    subtotal: string;
    discountTotal: string;
    taxTotal: string;
    serviceChargeTotal: string;
    roundingAdjustment: string;
    grandTotal: string;
    status: OrderStatus;
    createdBy: UUID;
    updatedBy: UUID;
    operatorStaffId?: UUID | null;
  }, transaction: Transaction): Promise<Order>;
  update(id: UUID, input: UpdateOrderInput & Partial<{ subtotal: string; discountTotal: string; taxTotal: string; serviceChargeTotal: string; roundingAdjustment: string; grandTotal: string; status: OrderStatus; placedAt?: Date | null; confirmedAt?: Date | null; completedAt?: Date | null; cancelledAt?: Date | null; cancelReason?: string | null; voidedAt?: Date | null; voidReason?: string | null; updatedBy: UUID; }>, transaction: Transaction): Promise<Order | null>;
}

export interface OrderItemRepository {
  createMany(items: Array<OrderItemInput & { orderId: UUID; unitPrice: string; lineSubtotal: string; discountAmount: string; taxAmount: string; lineTotal: string }>, transaction: Transaction): Promise<OrderItem[]>;
  replaceForOrder(orderId: UUID, items: Array<OrderItemInput & { unitPrice: string; lineSubtotal: string; discountAmount: string; taxAmount: string; lineTotal: string }>, transaction: Transaction): Promise<OrderItem[]>;
  listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderItem[]>;
}

export interface OrderItemModifierRepository {
  createMany(items: Array<{ orderItemId: UUID; modifierId: UUID | null; name: string; priceAdjustment: string; quantity: number; totalAdjustment: string }>, transaction: Transaction): Promise<OrderItemModifier[]>;
  replaceForOrderItem(orderItemId: UUID, items: Array<{ modifierId: UUID | null; name: string; priceAdjustment: string; quantity: number; totalAdjustment: string }>, transaction: Transaction): Promise<OrderItemModifier[]>;
  listByOrderItem(orderItemId: UUID, transaction?: Transaction | null): Promise<OrderItemModifier[]>;
}

export interface OrderDiscountRepository {
  createMany(items: Array<{ orderId: UUID } & OrderDiscountInput & { amount: string }>, transaction: Transaction): Promise<OrderDiscount[]>;
  replaceForOrder(orderId: UUID, items: Array<OrderDiscountInput & { amount: string }>, transaction: Transaction): Promise<OrderDiscount[]>;
  listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderDiscount[]>;
}

export interface OrderTaxRepository {
  createMany(items: Array<{ orderId: UUID; taxCategoryId?: UUID | null; name: string; rate: string; taxableAmount: string; amount: string }>, transaction: Transaction): Promise<OrderTax[]>;
  replaceForOrder(orderId: UUID, items: Array<{ taxCategoryId?: UUID | null; name: string; rate: string; taxableAmount: string; amount: string }>, transaction: Transaction): Promise<OrderTax[]>;
  listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderTax[]>;
}

export interface OrderPaymentRepository {
  createMany(items: Array<{ orderId: UUID } & OrderPaymentInput>, transaction: Transaction): Promise<OrderPayment[]>;
  replaceForOrder(orderId: UUID, items: Array<OrderPaymentInput>, transaction: Transaction): Promise<OrderPayment[]>;
  listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderPayment[]>;
}

export interface OrderStatusHistoryRepository {
  create(input: Omit<OrderStatusHistory, 'id' | 'createdAt' | 'updatedAt'>, transaction: Transaction): Promise<OrderStatusHistory>;
  listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<OrderStatusHistory[]>;
}

export interface OrderNumberCounterRepository {
  allocateNextNumber(input: { restaurantId: UUID; outletId?: UUID | null; resetFrequency: string; periodKey: string; prefix: string; startingNumber: number }, transaction: Transaction): Promise<number>;
}

export interface OrderIdempotencyRepository {
  findByKey(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string }, transaction?: Transaction | null): Promise<{ id: UUID; orderId: UUID | null; requestHash: string } | null>;
  create(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<{ id: UUID; orderId: UUID | null; requestHash: string }>;
  linkOrder(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; orderId: UUID }, transaction: Transaction): Promise<void>;
}

export interface OrderCatalogRepository {
  findMenuItem(menuItemId: UUID, transaction?: Transaction | null): Promise<MenuItem | null>;
  findMenuItemPrice(input: { menuItemId: UUID; variantId?: UUID | null; restaurantId: UUID; outletId?: UUID | null; pricingModeOverride?: CatalogPricingMode }, transaction?: Transaction | null): Promise<MenuItemPrice | null>;
  findMenuItemVariant(input: { menuItemId: UUID; variantId: UUID }, transaction?: Transaction | null): Promise<MenuItemVariant | null>;
  findActiveVariants(menuItemId: UUID, transaction?: Transaction | null): Promise<MenuItemVariant[]>;
  findPricingMode(restaurantId: UUID, transaction?: Transaction | null): Promise<CatalogPricingMode>;
  findAvailability(input: { menuItemId: UUID; outletId?: UUID | null }, transaction?: Transaction | null): Promise<MenuItemAvailability | null>;
  findAttachedModifierGroups(menuItemId: UUID, transaction?: Transaction | null): Promise<MenuItemModifierGroup[]>;
  findModifierGroup(modifierGroupId: UUID, transaction?: Transaction | null): Promise<ModifierGroup | null>;
  findModifier(modifierId: UUID, transaction?: Transaction | null): Promise<Modifier | null>;
  findTaxCategory(taxCategoryId: UUID, transaction?: Transaction | null): Promise<TaxCategory | null>;
}

export interface OrderScopeLookupRepository {
  findRestaurantById(id: UUID): Promise<Restaurant | null>;
  findOutletById(id: UUID): Promise<Outlet | null>;
}

export interface OrderSettingsRepository {
  findRestaurantSettings(restaurantId: UUID, transaction?: Transaction | null): Promise<RestaurantSettings | null>;
  findOutletSettings(outletId: UUID, transaction?: Transaction | null): Promise<OutletSettings | null>;
}
