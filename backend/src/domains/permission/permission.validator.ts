import Joi from "joi";

export const addPermissionToRoleSchema = Joi.object({
  roleId: Joi.string().uuid().required(),
  permissionId: Joi.string().uuid().required(),
});

export const removePermissionFromRoleSchema = Joi.object({
  roleId: Joi.string().uuid().required(),
  permissionId: Joi.string().uuid().required(),
});
