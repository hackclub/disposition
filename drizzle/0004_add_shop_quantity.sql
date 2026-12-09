ALTER TABLE "shop_items" ADD COLUMN "max_quantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "quantity" integer DEFAULT 1 NOT NULL;