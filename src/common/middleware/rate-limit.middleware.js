import { rateLimit } from 'express-rate-limit';

export const rateLimiter = (limit = 100, windowInSeconds = 60) => {
    return rateLimit({
        windowMs: windowInSeconds * 1000,
        limit: limit,
        message: {
            message: "Too many requests, please try again later.",
            statusCode: 429
        },
        standardHeaders: 'draft-7',
        legacyHeaders: false,
    });
};
