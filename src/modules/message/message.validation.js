import Joi from "joi";

export const sendMessageSchema = {
    params: Joi.object({
        receiverId: Joi.string().hex().length(24).required().messages({
            'string.length': 'Invalid receiver ID format',
            'string.hex': 'Invalid receiver ID format'
        }),
    }).required(),
    body: Joi.object({
        content: Joi.string().min(2).max(10000),
    }).required(),
    files: Joi.array().items(
        Joi.object({
            fieldname: Joi.string().required(),
            originalname: Joi.string().required(),
            encoding: Joi.string().required(),
            mimetype: Joi.string().valid("image/jpeg", "image/png", "image/gif", "image/webp").required(),
            destination: Joi.string().required(),
            filename: Joi.string().required(),
            path: Joi.string().required(),
            size: Joi.number().max(5 * 1024 * 1024).required(),
        })
    ).optional(),
};

export const getMessagesSchema = {
    // No params or body needed typically for getting own messages, 
    // but maybe query for pagination if desired in the future.
    headers: Joi.object({
        authorization: Joi.string().required()
    }).unknown(true)
};

export const deleteMessageSchema = {
    params: Joi.object({
        messageId: Joi.string().hex().length(24).required().messages({
            'string.length': 'Invalid message ID format',
            'string.hex': 'Invalid message ID format'
        }),
    }).required(),
};

export const getOneMessageSchema = {
    params: Joi.object({
        messageId: Joi.string().hex().length(24).required().messages({
            'string.length': 'Invalid message ID format',
            'string.hex': 'Invalid message ID format'
        }),
    }).required(),
};
