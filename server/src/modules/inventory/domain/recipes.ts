export type RecipeStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export interface RecipeComponentInput {
  inventoryItemId: string;
  quantity: string;
  unitId: string;
  wastePercent: string;
  notes?: string | null;
}

export interface RecipeInput {
  menuItemId: string;
  name: string;
  description?: string | null;
  yieldQuantity: string;
  yieldUnitId: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  components: RecipeComponentInput[];
}

export interface RecipeListQuery {
  restaurantId: string;
  outletId: string;
  menuItemId?: string;
  status?: RecipeStatus;
  search?: string;
  page: number;
  pageSize: number;
  sortBy?: 'name' | 'version' | 'status' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface RecipeUnit {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  unitType: string;
  baseUnitCode: string | null;
  conversionFactor: string;
  precision: number;
}

export interface RecipeComponentView {
  id: string;
  inventoryItemId: string;
  itemName: string;
  sku: string;
  quantity: string;
  unit: RecipeUnit;
  wastePercent: string;
  convertedBaseQuantity: string;
  baseUnit: string;
  notes: string | null;
}

export interface RecipeView {
  id: string;
  restaurantId: string;
  outletId: string;
  menuItemId: string;
  menuItemName: string;
  name: string;
  description: string | null;
  version: number;
  status: RecipeStatus;
  yieldQuantity: string;
  yieldUnit: RecipeUnit;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  componentCount: number;
  components: RecipeComponentView[];
  createdAt: Date;
  updatedAt: Date;
}

export type RecipeSummary = Omit<RecipeView, 'components'>;

export interface ConsumptionPreviewInput {
  quantity: string;
}

export interface ConsumptionLine {
  inventoryItemId: string;
  itemName: string;
  sku: string;
  requiredQuantity: string;
  unit: RecipeUnit;
  requiredBaseQuantity: string;
  baseUnit: string;
  wastePercent: string;
}

export interface ConsumptionPreview {
  recipeId: string;
  menuItemId: string;
  menuItemName: string;
  outletId: string;
  soldQuantity: string;
  yieldQuantity: string;
  yieldUnit: RecipeUnit;
  lines: ConsumptionLine[];
  theoreticalOnly: true;
  stockMutated: false;
}

export interface RecipeActor {
  organizationId: string | null;
  workspaceId: string | null;
  restaurantId: string | null;
  outletId: string | null;
  authenticatedUserId: string | null;
  sessionId: string | null;
  requestId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}
