import Joi from "joi";

export const grantPermissionSchema = Joi.object({
  userId:       Joi.string().uuid().required(),
  permissionId: Joi.string().uuid().required(),
  granted:      Joi.boolean().required(),
  reason:       Joi.string().max(255).optional(),
});

export const createRoleSchema = Joi.object({
  name:          Joi.string().min(2).max(100).required(),
  description:   Joi.string().max(255).allow("").optional(),
  permissionIds: Joi.array().items(Joi.string().uuid()).min(1).required(),
});

export const updateRolePermissionsSchema = Joi.object({
  permissionIds: Joi.array().items(Joi.string().uuid()).required(),
});
