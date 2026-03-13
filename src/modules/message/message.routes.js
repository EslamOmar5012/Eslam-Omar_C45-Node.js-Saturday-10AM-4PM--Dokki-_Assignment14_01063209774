import { Router } from "express";
import * as messageController from "./message.controller.js";
import { localMulter, fileValidation, validation, authenticate, rateLimiter } from "../../common/index.js";
import { sendMessageSchema, getMessagesSchema, deleteMessageSchema, getOneMessageSchema } from "./message.validation.js";

const messageRouter = Router({
    caseSensitive: true,
    strict: true,
    mergeParams: true
});


messageRouter.post(
    "/:receiverId",
    rateLimiter(5, 30),
    (req, res, next) => {
        if (req.headers.authorization) {
            return authenticate(req, res, next);
        }
        next();
    },
    localMulter({ folder: "messages", validExtensions: fileValidation.image }).array("attachments", 5),
    validation(sendMessageSchema),
    messageController.sendMessageController
);

messageRouter.get(
    "/",
    authenticate,
    validation(getMessagesSchema),
    messageController.getMessagesController
);

messageRouter.get(
    "/:messageId",
    authenticate,
    validation(getOneMessageSchema),
    messageController.getOneMessageController
);

messageRouter.delete(
    "/:messageId",
    authenticate,
    validation(deleteMessageSchema),
    messageController.deleteMessageController
);

export default messageRouter;
