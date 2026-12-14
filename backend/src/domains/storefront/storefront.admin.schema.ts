import Joi from "joi";

export const ADMIN_FILTERS = [
  "all",
  "attention",
  "customised",
  "default",
  "domain_issues",
] as const;
export type AdminFilter = (typeof ADMIN_FILTERS)[number];

export const adminListQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(25),
  search: Joi.string().trim().max(100).allow("").default(""),
  filter: Joi.string()
    .valid(...ADMIN_FILTERS)
    .default("all"),
});

export const adminTenantParamSchema = Joi.object({
  tenantId: Joi.string().uuid().required(),
});
