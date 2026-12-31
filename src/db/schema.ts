// Stocking database schema (Turso / libSQL via Drizzle ORM).
// Covers milestone 2 (SHL-85: database structure) and milestone 3
// (households, members, invitations, per-user preferences) and lays the
// tables for later milestones (catalog, stock, shopping, recipes, household chores).
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => integer("created_at", { mode: "timestamp_ms" }).default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`).notNull();
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull();

// ---------- Milestone 3: households, members, invitations ----------

export const households = sqliteTable("households", {
  id: id(),
  name: text("name").notNull(),
  /** Short human-friendly code used to join the household. */
  joinCode: text("join_code").notNull().unique(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const householdRole = ["admin", "member"] as const;

export const householdMembers = sqliteTable(
  "household_members",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: householdRole }).default("member").notNull(),
    /** Per-household nickname (as in HomeCheck). */
    nickname: text("nickname"),
    joinedAt: createdAt(),
  },
  (t) => [
    uniqueIndex("household_members_household_user_uq").on(t.householdId, t.userId),
    index("household_members_user_idx").on(t.userId),
  ],
);

export const householdInvitations = sqliteTable(
  "household_invitations",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    /** Optional email for invitations sent by email; link/code invites leave it null. */
    email: text("email"),
    token: text("token").notNull().unique(),
    role: text("role", { enum: householdRole }).default("member").notNull(),
    invitedBy: text("invited_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    acceptedAt: integer("accepted_at", { mode: "timestamp_ms" }),
    acceptedBy: text("accepted_by").references(() => user.id, { onDelete: "set null" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("household_invitations_household_idx").on(t.householdId)],
);

/** Per-user settings: active household and appearance (theme, palette, font size). */
export const userPreferences = sqliteTable("user_preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  activeHouseholdId: text("active_household_id").references(() => households.id, { onDelete: "set null" }),
  theme: text("theme", { enum: ["light", "dark", "auto"] }).default("auto").notNull(),
  palette: text("palette").default("sage").notNull(),
  fontSize: text("font_size", { enum: ["small", "regular", "large"] }).default("regular").notNull(),
  expiryAlertDays: integer("expiry_alert_days").default(7).notNull(),
  updatedAt: updatedAt(),
});

// ---------- Milestone 4: locations, catalog, units, stores ----------

export const locations = sqliteTable(
  "locations",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    emoji: text("emoji"),
    /** Freezer locations: moving stock here can mark it frozen (SHL-109). */
    isFreezer: integer("is_freezer", { mode: "boolean" }).default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("locations_household_name_uq").on(t.householdId, t.name)],
);

export const categories = sqliteTable(
  "categories",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Supermarket department used to sort shopping lists. */
    storeDepartment: text("store_department"),
    defaultShelfLifeDays: integer("default_shelf_life_days"),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (t) => [uniqueIndex("categories_household_name_uq").on(t.householdId, t.name)],
);

export const units = sqliteTable(
  "units",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    pluralName: text("plural_name"),
  },
  (t) => [uniqueIndex("units_household_name_uq").on(t.householdId, t.name)],
);

export const unitConversions = sqliteTable(
  "unit_conversions",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    fromUnitId: text("from_unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
    toUnitId: text("to_unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
    /** Product-specific conversion when set; otherwise generic. */
    productId: text("product_id"),
    factor: real("factor").notNull(),
  },
  (t) => [index("unit_conversions_household_idx").on(t.householdId)],
);

/** Parent product grouping variants, e.g. "milk" grouping "Tnuva milk 3%". */
export const parentProducts = sqliteTable(
  "parent_products",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("parent_products_household_name_uq").on(t.householdId, t.name)],
);

export const products = sqliteTable(
  "products",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    parentProductId: text("parent_product_id").references(() => parentProducts.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    emoji: text("emoji"),
    imageUrl: text("image_url"),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    defaultLocationId: text("default_location_id").references(() => locations.id, { onDelete: "set null" }),
    unitId: text("unit_id").references(() => units.id, { onDelete: "set null" }),
    minQuantity: real("min_quantity"),
    defaultShelfLifeDays: integer("default_shelf_life_days"),
    daysAfterOpening: integer("days_after_opening"),
    /** Location the opened package is moved to (SHL-105). */
    openLocationId: text("open_location_id").references(() => locations.id, { onDelete: "set null" }),
    /** Grocy distinguishes "best before" from "expires" (SHL-104). */
    expiryKind: text("expiry_kind", { enum: ["best_before", "expires"] }).default("best_before").notNull(),
    defaultStoreId: text("default_store_id").references(() => stores.id, { onDelete: "set null" }),
    doNotFreeze: integer("do_not_freeze", { mode: "boolean" }).default(false).notNull(),
    daysAfterFreezing: integer("days_after_freezing"),
    daysAfterThawing: integer("days_after_thawing"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("products_household_idx").on(t.householdId), index("products_name_idx").on(t.householdId, t.name)],
);

export const barcodes = sqliteTable(
  "barcodes",
  {
    id: id(),
    householdId: text("household_id").references(() => households.id, { onDelete: "cascade" }),
    productId: text("product_id").references(() => products.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name"),
    brand: text("brand"),
    source: text("source", { enum: ["manual", "yochananof", "osherad", "openfoodfacts"] }).default("manual").notNull(),
  },
  (t) => [index("barcodes_code_idx").on(t.code)],
);

export const stores = sqliteTable(
  "stores",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("stores_household_name_uq").on(t.householdId, t.name)],
);

export const productPrices = sqliteTable(
  "product_prices",
  {
    id: id(),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
    price: real("price").notNull(),
    quantity: real("quantity").default(1).notNull(),
    purchasedAt: integer("purchased_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("product_prices_product_idx").on(t.productId)],
);

// ---------- Milestone 5: stock ----------

export const stockBatches = sqliteTable(
  "stock_batches",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    locationId: text("location_id").references(() => locations.id, { onDelete: "set null" }),
    quantity: real("quantity").notNull(),
    bestBefore: integer("best_before", { mode: "timestamp_ms" }),
    openedAt: integer("opened_at", { mode: "timestamp_ms" }),
    frozen: integer("frozen", { mode: "boolean" }).default(false).notNull(),
    frozenAt: integer("frozen_at", { mode: "timestamp_ms" }),
    thawedAt: integer("thawed_at", { mode: "timestamp_ms" }),
    expiryKind: text("expiry_kind", { enum: ["best_before", "expires"] }).default("best_before").notNull(),
    purchasedAt: integer("purchased_at", { mode: "timestamp_ms" }),
    price: real("price"),
    storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("stock_batches_household_idx").on(t.householdId), index("stock_batches_product_idx").on(t.productId)],
);

export const stockMovementType = ["purchase", "consume", "open", "move", "inventory", "freeze", "unfreeze", "discard", "undo"] as const;

export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    batchId: text("batch_id").references(() => stockBatches.id, { onDelete: "set null" }),
    type: text("type", { enum: stockMovementType }).notNull(),
    quantityDelta: real("quantity_delta").notNull(),
    fromLocationId: text("from_location_id").references(() => locations.id, { onDelete: "set null" }),
    toLocationId: text("to_location_id").references(() => locations.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    note: text("note"),
    undoneAt: integer("undone_at", { mode: "timestamp_ms" }),
    reversesMovementId: text("reverses_movement_id"),
    /** JSON snapshot of affected batches before/after, used to undo (SHL-108). */
    payload: text("payload", { mode: "json" }).$type<unknown>(),
    createdAt: createdAt(),
  },
  (t) => [index("stock_movements_household_idx").on(t.householdId, t.createdAt)],
);

// ---------- Milestone 7: shopping lists ----------

export const shoppingLists = sqliteTable(
  "shopping_lists",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isDefault: integer("is_default", { mode: "boolean" }).default(false).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("shopping_lists_household_idx").on(t.householdId)],
);

export const shoppingItems = sqliteTable(
  "shopping_items",
  {
    id: id(),
    listId: text("list_id").notNull().references(() => shoppingLists.id, { onDelete: "cascade" }),
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    quantity: real("quantity"),
    unitId: text("unit_id").references(() => units.id, { onDelete: "set null" }),
    source: text("source", { enum: ["manual", "low_stock", "expiring", "recipe"] }).default("manual").notNull(),
    note: text("note"),
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }),
    checkedBy: text("checked_by").references(() => user.id, { onDelete: "set null" }),
    /** Quantity collected so far in shopping mode (partial collection, SHL-119). */
    pickedQuantity: real("picked_quantity").default(0).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("shopping_items_list_idx").on(t.listId)],
);

// ---------- Milestone 8: recipes & meal plan ----------

export const recipes = sqliteTable(
  "recipes",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    instructions: text("instructions"),
    servings: integer("servings"),
    prepMinutes: integer("prep_minutes"),
    imageUrl: text("image_url"),
    sourceUrl: text("source_url"),
    tags: text("tags", { mode: "json" }).$type<string[]>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("recipes_household_idx").on(t.householdId)],
);

export const recipeIngredients = sqliteTable(
  "recipe_ingredients",
  {
    id: id(),
    recipeId: text("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    quantity: real("quantity"),
    unitId: text("unit_id").references(() => units.id, { onDelete: "set null" }),
    optional: integer("optional", { mode: "boolean" }).default(false).notNull(),
  },
  (t) => [index("recipe_ingredients_recipe_idx").on(t.recipeId)],
);

export const mealPlanEntries = sqliteTable(
  "meal_plan_entries",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // YYYY-MM-DD
    meal: text("meal", { enum: ["breakfast", "lunch", "dinner", "other"] }).default("dinner").notNull(),
    recipeId: text("recipe_id").references(() => recipes.id, { onDelete: "set null" }),
    title: text("title"),
    servings: integer("servings"),
  },
  (t) => [index("meal_plan_household_date_idx").on(t.householdId, t.date)],
);

// ---------- Milestone 9: household management ----------

export const chores = sqliteTable(
  "chores",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    intervalDays: integer("interval_days"),
    nextDueAt: integer("next_due_at", { mode: "timestamp_ms" }),
    assignedTo: text("assigned_to").references(() => user.id, { onDelete: "set null" }),
    lastDoneAt: integer("last_done_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("chores_household_idx").on(t.householdId)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: text("category"),
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    assignedTo: text("assigned_to").references(() => user.id, { onDelete: "set null" }),
    doneAt: integer("done_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_household_idx").on(t.householdId)],
);

export const equipment = sqliteTable(
  "equipment",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    locationId: text("location_id").references(() => locations.id, { onDelete: "set null" }),
    manualUrl: text("manual_url"),
    warrantyUntil: integer("warranty_until", { mode: "timestamp_ms" }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("equipment_household_idx").on(t.householdId)],
);

export const batteries = sqliteTable(
  "batteries",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    deviceName: text("device_name").notNull(),
    batteryType: text("battery_type"),
    quantity: integer("quantity").default(1).notNull(),
    replacedAt: integer("replaced_at", { mode: "timestamp_ms" }),
    expectedLifeDays: integer("expected_life_days"),
  },
  (t) => [index("batteries_household_idx").on(t.householdId)],
);

export const calendarEvents = sqliteTable(
  "calendar_events",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [index("calendar_events_household_idx").on(t.householdId, t.startsAt)],
);

// ---------- Milestone 10: notifications ----------

export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_household_idx").on(t.householdId, t.createdAt)],
);

export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.endpoint] })],
);

// ---------- Milestone 6: receipts (SHL-112..SHL-114) ----------

export const receipts = sqliteTable(
  "receipts",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["upload", "link", "text"] }).notNull(),
    fileName: text("file_name"),
    sourceUrl: text("source_url"),
    storeName: text("store_name"),
    purchasedOn: text("purchased_on"), // YYYY-MM-DD
    total: real("total"),
    /** How the items were extracted: pdf-text, html, plain-text, image (no extraction), ai. */
    extraction: text("extraction").default("plain-text").notNull(),
    status: text("status", { enum: ["review", "confirmed", "discarded"] }).default("review").notNull(),
    rawText: text("raw_text"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("receipts_household_idx").on(t.householdId, t.createdAt)],
);

export const receiptItems = sqliteTable(
  "receipt_items",
  {
    id: id(),
    receiptId: text("receipt_id").notNull().references(() => receipts.id, { onDelete: "cascade" }),
    position: integer("position").default(0).notNull(),
    rawName: text("raw_name").notNull(),
    barcode: text("barcode"),
    quantity: real("quantity").default(1).notNull(),
    /** Unit the quantity is in (SHL-146). Null for receipts created before units were stored. */
    unitId: text("unit_id").references(() => units.id, { onDelete: "set null" }),
    price: real("price"),
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    /** food goes to stock; household (cleaning, disposables...) is kept for records only. */
    kind: text("kind", { enum: ["food", "household"] }).default("food").notNull(),
    included: integer("included", { mode: "boolean" }).default(true).notNull(),
    bestBefore: text("best_before"), // YYYY-MM-DD
    locationId: text("location_id").references(() => locations.id, { onDelete: "set null" }),
  },
  (t) => [index("receipt_items_receipt_idx").on(t.receiptId)],
);

// ---------- Milestone 8: recipe details and dietary preferences (SHL-121..SHL-127) ----------

export const recipeDetails = sqliteTable("recipe_details", {
  recipeId: text("recipe_id").primaryKey().references(() => recipes.id, { onDelete: "cascade" }),
  emoji: text("emoji"),
  /** meat | dairy | pareve | unknown */
  kashrut: text("kashrut", { enum: ["meat", "dairy", "pareve", "unknown"] }).default("unknown").notNull(),
  vegetarian: integer("vegetarian", { mode: "boolean" }).default(false).notNull(),
  vegan: integer("vegan", { mode: "boolean" }).default(false).notNull(),
  /** Allergens / sensitivities contained, e.g. ["גלוטן", "אגוזים"]. */
  allergens: text("allergens", { mode: "json" }).$type<string[]>(),
});

export const householdFoodPreferences = sqliteTable("household_food_preferences", {
  householdId: text("household_id").primaryKey().references(() => households.id, { onDelete: "cascade" }),
  kosherOnly: integer("kosher_only", { mode: "boolean" }).default(false).notNull(),
  vegetarian: integer("vegetarian", { mode: "boolean" }).default(false).notNull(),
  vegan: integer("vegan", { mode: "boolean" }).default(false).notNull(),
  avoidAllergens: text("avoid_allergens", { mode: "json" }).$type<string[]>(),
  updatedAt: updatedAt(),
});

// ---------- Milestone 9: household management (SHL-128..SHL-133) ----------

export const equipmentDetails = sqliteTable("equipment_details", {
  equipmentId: text("equipment_id").primaryKey().references(() => equipment.id, { onDelete: "cascade" }),
  instructions: text("instructions"),
  emoji: text("emoji"),
});

export const customFieldEntity = ["product", "equipment", "chore", "task"] as const;

export const customFields = sqliteTable(
  "custom_fields",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    entity: text("entity", { enum: customFieldEntity }).notNull(),
    name: text("name").notNull(),
    fieldType: text("field_type", { enum: ["text", "number", "date", "checkbox"] }).default("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("custom_fields_household_entity_name_uq").on(t.householdId, t.entity, t.name)],
);

export const customFieldValues = sqliteTable(
  "custom_field_values",
  {
    fieldId: text("field_id").notNull().references(() => customFields.id, { onDelete: "cascade" }),
    entityId: text("entity_id").notNull(),
    value: text("value"),
  },
  (t) => [primaryKey({ columns: [t.fieldId, t.entityId] })],
);

export const customLists = sqliteTable(
  "custom_lists",
  {
    id: id(),
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: createdAt(),
  },
  (t) => [index("custom_lists_household_idx").on(t.householdId)],
);

export const customListItems = sqliteTable(
  "custom_list_items",
  {
    id: id(),
    listId: text("list_id").notNull().references(() => customLists.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: integer("done", { mode: "boolean" }).default(false).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("custom_list_items_list_idx").on(t.listId)],
);

// ---------- Milestone 10: notifications, push and reminders (SHL-134, SHL-135) ----------

/** Per-user dismissal / snooze of computed alerts in the notification center. */
export const alertStates = sqliteTable(
  "alert_states",
  {
    householdId: text("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** Stable alert key, e.g. "expiry:<batchId>:<date>" or "low:<productId>". */
    alertKey: text("alert_key").notNull(),
    status: text("status", { enum: ["dismissed", "snoozed"] }).notNull(),
    snoozedUntil: integer("snoozed_until", { mode: "timestamp_ms" }),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.userId, t.alertKey] })],
);

/** Per-user notification preferences (SHL-135). */
export const notificationSettings = sqliteTable("notification_settings", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  pushEnabled: integer("push_enabled", { mode: "boolean" }).default(false).notNull(),
  expiryAlerts: integer("expiry_alerts", { mode: "boolean" }).default(true).notNull(),
  lowStockAlerts: integer("low_stock_alerts", { mode: "boolean" }).default(true).notNull(),
  householdAlerts: integer("household_alerts", { mode: "boolean" }).default(true).notNull(),
  weeklyShopping: integer("weekly_shopping", { mode: "boolean" }).default(true).notNull(),
  /** 0 = Sunday ... 6 = Saturday. */
  weeklyShoppingDay: integer("weekly_shopping_day").default(4).notNull(),
  monthlyStock: integer("monthly_stock", { mode: "boolean" }).default(true).notNull(),
  updatedAt: updatedAt(),
});

/** Last time reminders were checked/sent for a user (avoids duplicate pushes). */
export const reminderLog = sqliteTable(
  "reminder_log",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    dayKey: text("day_key").notNull(),
    sentAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.dayKey] })],
);
