import { QueryTypes, Sequelize, Transaction } from 'sequelize';
import { ReorderConfigurationView, ReplenishmentListQuery, ReplenishmentListResult, StockAlert } from '../domain/replenishment';

interface ReplenishmentRow {
  id: string | null;
  inventoryItemId: string;
  itemName: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  unit: string;
  outletId: string;
  outletName: string;
  availableStock: string;
  onHand: string;
  reserved: string;
  reorderPoint: string | null;
  reorderQuantity: string | null;
  maximumStockLevel: string | null;
  enabled: boolean;
  lastUpdatedAt: Date;
}

function pagination(query: ReplenishmentListQuery, total: number) {
  return {
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

function baseItemQuery(alertsOnly: boolean): string {
  return `
    FROM inventory_items i
    JOIN inventory_categories c ON c.id = i.category_id
    JOIN inventory_units u ON u.id = i.unit_id
    JOIN outlets o ON o.id = :outletId AND o.restaurant_id = :restaurantId
    LEFT JOIN inventory_reorder_configs rc
      ON rc.inventory_item_id = i.id
      AND rc.restaurant_id = :restaurantId
      AND rc.outlet_id = :outletId
    LEFT JOIN stock_balances sb ON sb.inventory_item_id = i.id AND sb.outlet_id = :outletId
    WHERE i.restaurant_id = :restaurantId
      AND i.status = 'ACTIVE'
      AND (i.outlet_id IS NULL OR i.outlet_id = :outletId)
      ${alertsOnly ? 'AND rc.enabled = TRUE' : ''}
  `;
}

function projection(): string {
  return `
    SELECT
      rc.id AS "id",
      i.id AS "inventoryItemId",
      i.name AS "itemName",
      i.sku AS "sku",
      i.category_id AS "categoryId",
      c.name AS "categoryName",
      COALESCE(NULLIF(u.symbol, ''), u.code, u.name) AS "unit",
      o.id AS "outletId",
      o.name AS "outletName",
      COALESCE(sb.quantity_available, 0)::text AS "availableStock",
      COALESCE(sb.quantity_on_hand, 0)::text AS "onHand",
      COALESCE(sb.quantity_reserved, 0)::text AS "reserved",
      rc.reorder_point::text AS "reorderPoint",
      rc.reorder_quantity::text AS "reorderQuantity",
      rc.maximum_stock_level::text AS "maximumStockLevel",
      COALESCE(rc.enabled, FALSE) AS "enabled",
      GREATEST(
        COALESCE(rc.updated_at, i."updatedAt"),
        COALESCE(sb."updatedAt", rc.updated_at, i."updatedAt")
      ) AS "lastUpdatedAt"
  `;
}

export class SequelizeReplenishmentRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async listConfigurations(
    query: ReplenishmentListQuery,
  ): Promise<ReplenishmentListResult<ReorderConfigurationView>> {
    const where = `${baseItemQuery(false)}
      AND (:inventoryItemId IS NULL OR i.id = :inventoryItemId)
      AND (:categoryId IS NULL OR i.category_id = :categoryId)
      AND (:search IS NULL OR i.name ILIKE '%' || :search || '%' OR i.sku ILIKE '%' || :search || '%')`;
    const replacements = {
      restaurantId: query.restaurantId,
      outletId: query.outletId,
      inventoryItemId: query.inventoryItemId ?? null,
      categoryId: query.categoryId ?? null,
      search: query.search?.trim() || null,
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    };
    const [rows, countRows] = await Promise.all([
      this.sequelize.query<ReplenishmentRow>(
        `${projection()} ${where} ORDER BY i.name ASC, i.id ASC LIMIT :limit OFFSET :offset`,
        { type: QueryTypes.SELECT, replacements },
      ),
      this.sequelize.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total ${where}`,
        { type: QueryTypes.SELECT, replacements },
      ),
    ]);
    return {
      data: rows,
      pagination: pagination(query, Number(countRows[0]?.total ?? 0)),
    };
  }

  async listAlerts(query: ReplenishmentListQuery): Promise<ReplenishmentListResult<StockAlert>> {
    const statusFilter = query.status ?? 'LOW';
    const where = `${baseItemQuery(true)}
      AND (:inventoryItemId IS NULL OR i.id = :inventoryItemId)
      AND (:categoryId IS NULL OR i.category_id = :categoryId)
      AND (:search IS NULL OR i.name ILIKE '%' || :search || '%' OR i.sku ILIKE '%' || :search || '%')
      AND (
        :statusFilter = 'ALL'
        OR (:statusFilter = 'LOW' AND COALESCE(sb.quantity_available, 0) <= rc.reorder_point)
        OR (:statusFilter = 'NORMAL' AND COALESCE(sb.quantity_available, 0) > rc.reorder_point)
      )`;
    const replacements = {
      restaurantId: query.restaurantId,
      outletId: query.outletId,
      inventoryItemId: query.inventoryItemId ?? null,
      categoryId: query.categoryId ?? null,
      search: query.search?.trim() || null,
      statusFilter,
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    };
    const [rows, countRows] = await Promise.all([
      this.sequelize.query<ReplenishmentRow>(
        `${projection()} ${where}
         ORDER BY CASE WHEN COALESCE(sb.quantity_available, 0) <= rc.reorder_point THEN 0 ELSE 1 END,
                  COALESCE(sb.quantity_available, 0) ASC, i.name ASC, i.id ASC
         LIMIT :limit OFFSET :offset`,
        { type: QueryTypes.SELECT, replacements },
      ),
      this.sequelize.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total ${where}`,
        { type: QueryTypes.SELECT, replacements },
      ),
    ]);
    return {
      data: rows as StockAlert[],
      pagination: pagination(query, Number(countRows[0]?.total ?? 0)),
    };
  }

  async findConfiguration(
    inventoryItemId: string,
    restaurantId: string,
    outletId: string,
    transaction?: Transaction,
  ): Promise<ReorderConfigurationView | null> {
    const rows = await this.sequelize.query<ReplenishmentRow>(
      `${projection()} ${baseItemQuery(false)}
       AND i.id = :inventoryItemId
       LIMIT 1`,
      {
        type: QueryTypes.SELECT,
        transaction,
        replacements: { inventoryItemId, restaurantId, outletId },
      },
    );
    return rows[0] ?? null;
  }
}
