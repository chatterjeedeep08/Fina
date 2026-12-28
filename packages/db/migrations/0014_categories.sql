CREATE TABLE "category_rules" (
	"user_id" uuid NOT NULL,
	"payee" text NOT NULL,
	"side" text NOT NULL,
	"category" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "category_rules_user_id_payee_side_pk" PRIMARY KEY("user_id","payee","side"),
	CONSTRAINT "category_rules_side_check" CHECK ("category_rules"."side" in ('in', 'out'))
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "payee" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "category_chosen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "category_rules" ADD CONSTRAINT "category_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_payee_idx" ON "transactions" USING btree ("user_id","payee");