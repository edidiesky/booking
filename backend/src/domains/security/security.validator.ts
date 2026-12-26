import Joi from "joi";

export const setPinSchema = Joi.object({
  pin: Joi.string()
    .pattern(/^\d{4,6}$/)
    .required()
    .messages({
      "string.pattern.base": "PIN must be 4-6 digits.",
    }),
});

export const changePinSchema = Joi.object({
  currentPin: Joi.string().required(),
  newPin: Joi.string()
    .pattern(/^\d{4,6}$/)
    .required(),
});

export const resetPinSchema = Joi.object({
  password: Joi.string().required(),
  newPin: Joi.string()
    .pattern(/^\d{4,6}$/)
    .required(),
});

export const verifyOtpSchema = Joi.object({
  code: Joi.string().length(6).required(),
});
