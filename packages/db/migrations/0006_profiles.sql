CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"onboarding_step" text NOT NULL,
	"currency" char(3) NOT NULL,
	"monthly_income_minor" bigint,
	"income_frequency" text,
	"income_stability" text,
	"dependants" smallint,
	"shares_costs" boolean,
	"fixed_costs_minor" bigint,
	"fixed_costs_breakdown" jsonb,
	"has_emergency_fund" boolean,
	"debts_summary" jsonb,
	"risk_answers" jsonb,
	"risk_appetite" text,
	"tax_regime" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_step_check" CHECK ("profiles"."onboarding_step" in ('country', 'income', 'household', 'fixed_costs', 'debts', 'risk', 'tax', 'done')),
	CONSTRAINT "profiles_income_check" CHECK ("profiles"."monthly_income_minor" >= 0),
	CONSTRAINT "profiles_frequency_check" CHECK ("profiles"."income_frequency" in ('monthly', 'weekly', 'irregular')),
	CONSTRAINT "profiles_stability_check" CHECK ("profiles"."income_stability" in ('salaried', 'variable', 'business')),
	CONSTRAINT "profiles_dependants_check" CHECK ("profiles"."dependants" >= 0),
	CONSTRAINT "profiles_fixed_costs_check" CHECK ("profiles"."fixed_costs_minor" >= 0),
	CONSTRAINT "profiles_appetite_check" CHECK ("profiles"."risk_appetite" in ('cautious', 'balanced', 'adventurous')),
	CONSTRAINT "profiles_regime_check" CHECK ("profiles"."tax_regime" in ('old', 'new', 'unsure'))
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;