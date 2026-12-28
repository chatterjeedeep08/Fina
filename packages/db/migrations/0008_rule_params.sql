CREATE TABLE "rule_params" (
	"country_code" char(2) NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	"source_url" text NOT NULL,
	"source_title" text NOT NULL,
	CONSTRAINT "rule_params_country_code_key_valid_from_pk" PRIMARY KEY("country_code","key","valid_from"),
	CONSTRAINT "rule_params_dates_check" CHECK ("rule_params"."valid_to" >= "rule_params"."valid_from"),
	CONSTRAINT "rule_params_source_check" CHECK ("rule_params"."source_url" like 'https://%')
);
